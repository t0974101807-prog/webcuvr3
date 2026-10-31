import { useMemo, useState } from "react";
import * as XLSX from "@e965/xlsx";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BarChart3,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import {
  calculateHistogram,
  calculateSpectrum,
  chooseDefaultAnalysisColumns,
  deriveUniformSampleRate,
  normalizeWorksheetRows,
  numericValues,
  type AnalysisTable,
} from "../utils/dataAnalysis";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function DataAnalysisTool() {
  const [table, setTable] = useState<AnalysisTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [selectedY, setSelectedY] = useState("");
  const [selectedX, setSelectedX] = useState("");
  const [chartType, setChartType] = useState<"line" | "area" | "bar">("line");
  const [binCount, setBinCount] = useState(20);
  const [sampleRate, setSampleRate] = useState("");
  const [error, setError] = useState("");

  const numericColumns = useMemo(
    () => table?.columns.filter((column) => numericValues(table.rows, column.key).length > 0) || [],
    [table],
  );
  const yValues = useMemo(
    () => table && selectedY ? numericValues(table.rows, selectedY) : [],
    [table, selectedY],
  );
  const sampleRateFromX = useMemo(() => {
    if (!table || !selectedX) return null;
    const values = numericValues(table.rows, selectedX);
    return values.length === table.rows.length ? deriveUniformSampleRate(values) : null;
  }, [table, selectedX]);

  const histogram = useMemo(() => {
    if (!yValues.length) return [];
    try {
      return calculateHistogram(yValues, binCount);
    } catch {
      return [];
    }
  }, [binCount, yValues]);

  const spectrum = useMemo(() => {
    if (!table || !selectedY) return { points: [], message: "" };
    if (yValues.length < 8) return { points: [], message: "FFT cần ít nhất 8 mẫu số hợp lệ liên tiếp." };
    const rows = table.rows;
    const pairedSamples = rows.map((row) => {
      const yValue = numericValues([row], selectedY)[0];
      const xValue = selectedX ? numericValues([row], selectedX)[0] : null;
      return { y: yValue, x: xValue };
    });
    if (pairedSamples.some((sample) => sample.y === undefined || (selectedX && sample.x === undefined))) {
      return { points: [], message: "FFT yêu cầu các mẫu X/Y liên tiếp đều là số và không bị thiếu." };
    }

    const xValues = selectedX ? pairedSamples.map((sample) => sample.x as number) : [];
    const derivedRate = selectedX ? deriveUniformSampleRate(xValues) : null;
    if (selectedX && !derivedRate) {
      return {
        points: [],
        message: "Trục thời gian không tăng đều; hãy chuẩn hóa/resample dữ liệu trước khi tính FFT.",
      };
    }
    const rate = Number(sampleRate) > 0 ? Number(sampleRate) : derivedRate;
    if (!rate) {
      return {
        points: [],
        message: "Nhập tần số lấy mẫu (Hz) để tính FFT.",
      };
    }

    try {
      return {
        points: calculateSpectrum(pairedSamples.map((sample) => sample.y as number), rate),
        message: "",
      };
    } catch (analysisError) {
      return {
        points: [],
        message: analysisError instanceof Error ? analysisError.message : "Không thể tính FFT cho dữ liệu này.",
      };
    }
  }, [sampleRate, selectedX, selectedY, table, yValues.length]);

  const loadFile = async (file: File | undefined) => {
    setError("");
    setTable(null);
    setFileName("");
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("Tệp vượt giới hạn 10 MiB. Hãy giảm dung lượng rồi thử lại.");
      return;
    }
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setError("Chỉ hỗ trợ tệp CSV hoặc XLSX.");
      return;
    }

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined;
      if (!sheet || !sheet["!ref"]) throw new Error("Không tìm thấy bảng dữ liệu trong tệp.");
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      if (range.e.r + 1 > 10_001 || range.e.c + 1 > 100) {
        throw new Error("Giới hạn mỗi tệp là 10.000 dòng dữ liệu và 100 cột.");
      }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        defval: null,
        blankrows: false,
      });
      const parsed = normalizeWorksheetRows(rows);
      setTable(parsed);
      setFileName(`${file.name} · trang tính ${firstSheetName}`);
      const defaults = chooseDefaultAnalysisColumns(parsed);
      setSelectedY(defaults.y);
      setSelectedX(defaults.x);
      setSampleRate("");
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Không thể đọc tệp dữ liệu.");
    }
  };

  const chartData = useMemo(() => table?.rows.map((row, index) => ({
    ...row,
    sampleIndex: index + 1,
  })) || [], [table]);
  const Chart = chartType === "area" ? AreaChart : chartType === "bar" ? BarChart : LineChart;

  return (
    <section className="space-y-6" aria-labelledby="data-analysis-title">
      <header>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><Activity size={22} /></div>
          <div>
            <h2 id="data-analysis-title" className="text-2xl font-bold text-slate-900">Phân tích dữ liệu</h2>
            <p className="text-sm text-slate-500">Tải CSV/XLSX, chọn cột để vẽ biểu đồ, lập histogram và xem phổ FFT.</p>
          </div>
        </div>
      </header>

      <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-indigo-400 hover:bg-indigo-50/40">
        <Upload className="text-indigo-600" size={24} />
        <span className="font-semibold text-slate-800">Chọn tệp CSV hoặc XLSX</span>
        <span className="text-xs text-slate-500">Tối đa 10 MiB, 10.000 dòng và 100 cột. Tệp được phân tích ngay trên trình duyệt.</span>
        <input
          aria-label="Chọn tệp CSV hoặc XLSX"
          className="sr-only"
          type="file"
          accept=".csv,.xlsx"
          onChange={(event) => void loadFile(event.target.files?.[0])}
        />
      </label>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {fileName && table && (
        <>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <FileSpreadsheet size={16} className="text-emerald-600" />
            <span>{fileName}</span>
            <span>· {table.rows.length.toLocaleString()} dòng · {table.columns.length} cột</span>
          </div>

          <div className="grid gap-4 rounded-2xl border border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-semibold text-slate-700">
              Cột giá trị Y
              <select value={selectedY} onChange={(event) => setSelectedY(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
                {numericColumns.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Trục X (thời gian tính bằng giây để tự suy ra Hz)
              <select value={selectedX} onChange={(event) => setSelectedX(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
                <option value="">Chỉ số mẫu</option>
                {numericColumns.filter((column) => column.key !== selectedY).map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Kiểu biểu đồ dữ liệu
              <select value={chartType} onChange={(event) => setChartType(event.target.value as typeof chartType)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
                <option value="line">Đường</option>
                <option value="area">Vùng</option>
                <option value="bar">Cột</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Tần số lấy mẫu (Hz)
              <input
                type="number"
                min="0"
                step="any"
                value={sampleRate}
                onChange={(event) => setSampleRate(event.target.value)}
                placeholder={sampleRateFromX ? sampleRateFromX.toPrecision(6) : "Nhập tần số"}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
              />
            </label>
          </div>

          {selectedY ? (
            <>
              <div className="rounded-2xl border border-slate-200 p-4">
                <h3 className="mb-3 font-bold text-slate-800">Biểu đồ dữ liệu: {table.columns.find((column) => column.key === selectedY)?.label}</h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer>
                    <Chart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey={selectedX || "sampleIndex"} />
                      <YAxis />
                      <Tooltip />
                      {chartType === "area"
                        ? <Area dataKey={selectedY} name="Giá trị" stroke="#4f46e5" fill="#c7d2fe" connectNulls={false} />
                        : chartType === "bar"
                          ? <Bar dataKey={selectedY} name="Giá trị" fill="#4f46e5" />
                          : <Line dataKey={selectedY} name="Giá trị" stroke="#4f46e5" dot={false} connectNulls={false} />}
                    </Chart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 font-bold text-slate-800"><BarChart3 size={17} /> Phân bố (histogram)</h3>
                    <label className="text-xs text-slate-600">
                      Số khoảng
                      <input className="ml-2 w-16 rounded border border-slate-300 p-1" type="number" min={2} max={100} value={binCount} onChange={(event) => setBinCount(Math.min(100, Math.max(2, Number(event.target.value) || 2)))} />
                    </label>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer>
                      <BarChart data={histogram}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="bin" interval="preserveStartEnd" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="count" name="Số mẫu" fill="#0891b2" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 p-4">
                  <h3 className="mb-3 font-bold text-slate-800">Phổ biên độ FFT</h3>
                  {spectrum.message ? (
                    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{spectrum.message}</p>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer>
                        <LineChart data={spectrum.points}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="frequency" type="number" domain={[0, "dataMax"]} label={{ value: "Hz", position: "insideBottomRight", offset: -5 }} />
                          <YAxis />
                          <Tooltip />
                          <Line dataKey="magnitude" name="Biên độ" stroke="#c026d3" dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                FFT yêu cầu ít nhất 8 mẫu liên tiếp, có tần số lấy mẫu đúng; nếu chọn cột thời gian, các khoảng thời gian phải tăng đều. Dữ liệu bị thiếu không được nội suy hoặc bỏ qua. Phân tích chạy cục bộ trên trình duyệt và không tải tệp lên máy chủ.
              </p>
            </>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Không tìm thấy cột số để vẽ biểu đồ hoặc phân tích.</p>
          )}
        </>
      )}
    </section>
  );
}
