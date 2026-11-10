import { useMemo, useRef, useState, type ChangeEvent } from "react";
import * as XLSX from "@e965/xlsx";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BarChart3,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  aggregateRowsByCategory,
  calculateBoxPlot,
  calculateHistogram,
  calculateSpectrum,
  chooseDefaultCategoryColumn,
  chooseDefaultAnalysisColumns,
  downsampleChartRows,
  deriveUniformSampleRate,
  normalizeWorksheetRows,
  numericValues,
  summarizeNumericColumn,
  type GroupAggregation,
  type AnalysisTable,
} from "../utils/dataAnalysis";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function DataAnalysisTool() {
  const [table, setTable] = useState<AnalysisTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [selectedY, setSelectedY] = useState("");
  const [selectedX, setSelectedX] = useState("");
  const [aggregation, setAggregation] = useState<"rows" | GroupAggregation>("rows");
  const [chartType, setChartType] = useState<"line" | "area" | "bar" | "horizontalBar" | "pie" | "donut" | "scatter" | "boxPlot">("line");
  const [binCount, setBinCount] = useState(20);
  const [sampleRate, setSampleRate] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const uploadRequestRef = useRef(0);

  const numericColumns = useMemo(
    () => table?.columns.filter((column) => numericValues(table.rows, column.key).length > 0) || [],
    [table],
  );
  const yValues = useMemo(
    () => table && selectedY ? numericValues(table.rows, selectedY) : [],
    [table, selectedY],
  );
  const numericSummary = useMemo(
    () => table && selectedY ? summarizeNumericColumn(table.rows, selectedY) : null,
    [table, selectedY],
  );
  const missingCategoryCount = useMemo(() => {
    if (!table || !selectedX) return 0;
    return table.rows.filter((row) => {
      const value = row[selectedX];
      return value === null || value === undefined || !String(value).trim();
    }).length;
  }, [selectedX, table]);
  const sampleRateFromX = useMemo(() => {
    if (!table || !selectedX) return null;
    const values = numericValues(table.rows, selectedX);
    return values.length === table.rows.length ? deriveUniformSampleRate(values) : null;
  }, [table, selectedX]);

  const histogram = useMemo(() => {
    if (!yValues.length) return [];
    return calculateHistogram(yValues, binCount);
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
    const requestId = ++uploadRequestRef.current;
    setError("");
    setTable(null);
    setFileName("");
    setIsLoading(false);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("Tệp vượt giới hạn 10 MiB. Hãy giảm dung lượng rồi thử lại.");
      return;
    }
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setError("Chỉ hỗ trợ tệp CSV hoặc XLSX.");
      return;
    }

    setIsLoading(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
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
      if (requestId !== uploadRequestRef.current) return;
      setTable(parsed);
      setFileName(`${file.name} · trang tính ${firstSheetName}`);
      const defaults = chooseDefaultAnalysisColumns(parsed);
      setSelectedY(defaults.y);
      const categoryColumn = chooseDefaultCategoryColumn(parsed);
      setSelectedX(defaults.x || categoryColumn?.key || "");
      setAggregation(!defaults.x && categoryColumn ? "count" : "rows");
      setChartType(!defaults.x && categoryColumn ? "bar" : "line");
      setSampleRate("");
    } catch (parseError) {
      if (requestId !== uploadRequestRef.current) return;
      setError(parseError instanceof Error ? parseError.message : "Không thể đọc tệp dữ liệu.");
    } finally {
      if (requestId === uploadRequestRef.current) setIsLoading(false);
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    void loadFile(file);
  };

  const clearDataset = () => {
    uploadRequestRef.current += 1;
    setTable(null);
    setFileName("");
    setSelectedX("");
    setSelectedY("");
    setAggregation("rows");
    setSampleRate("");
    setError("");
  };

  const chartData = useMemo<{
    rows: Array<Record<string, unknown>>;
    xKey: string;
    yKey: string;
  }>(() => {
    if (!table || (!selectedY && aggregation !== "count")) {
      return { rows: [] as Array<Record<string, unknown>>, xKey: "", yKey: selectedY };
    }
    if (aggregation !== "rows" && selectedX) {
      return {
        rows: aggregateRowsByCategory(table.rows, selectedX, selectedY, aggregation),
        xKey: "category",
        yKey: "value",
      };
    }
    if (!selectedY) return { rows: [] as Array<Record<string, unknown>>, xKey: "", yKey: "" };

    const rows = table.rows.map((row, index) => ({
      ...row,
      sampleIndex: index + 1,
    }));
    return {
      rows: downsampleChartRows(rows, selectedY),
      xKey: selectedX || "sampleIndex",
      yKey: selectedY,
    };
  }, [aggregation, selectedX, selectedY, table]);
  const canUsePieChart = aggregation !== "rows"
    && chartData.rows.length > 0
    && chartData.rows.every((row) => Number(row[chartData.yKey]) >= 0)
    && chartData.rows.some((row) => Number(row[chartData.yKey]) > 0);
  const canUseScatterChart = aggregation === "rows"
    && yValues.length >= 2
    && (!selectedX || Boolean(table && numericValues(table.rows, selectedX).length === table.rows.length));
  const boxPlotSummary = useMemo(() => calculateBoxPlot(yValues), [yValues]);
  const canUseBoxPlot = Boolean(selectedY && boxPlotSummary);
  const activeChartType = chartType === "scatter" && !canUseScatterChart
    ? "line"
    : (chartType === "pie" || chartType === "donut") && !canUsePieChart
      ? "bar"
      : chartType === "boxPlot" && !canUseBoxPlot
        ? "line"
        : chartType;
  const Chart = activeChartType === "area" ? AreaChart : activeChartType === "bar" || activeChartType === "horizontalBar" ? BarChart : LineChart;
  const boxPlotX = (value: number) => boxPlotSummary && boxPlotSummary.maximum > boxPlotSummary.minimum
    ? 24 + ((value - boxPlotSummary.minimum) / (boxPlotSummary.maximum - boxPlotSummary.minimum)) * 592
    : 320;
  const scatterData = useMemo(
    () => chartData.rows.filter((row) =>
      row[chartData.xKey] !== null
      && row[chartData.xKey] !== undefined
      && row[chartData.xKey] !== ""
      && row[chartData.yKey] !== null
      && row[chartData.yKey] !== undefined
      && row[chartData.yKey] !== ""
      && Number.isFinite(Number(row[chartData.xKey]))
      && Number.isFinite(Number(row[chartData.yKey])),
    ),
    [chartData],
  );
  const canRenderChart = Boolean(selectedY || (selectedX && aggregation === "count"));

  return (
    <section className="space-y-6" aria-labelledby="data-analysis-title">
      <header>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><Activity size={22} /></div>
          <div>
            <h2 id="data-analysis-title" className="text-2xl font-bold text-slate-900">Phân tích dữ liệu</h2>
            <p className="text-sm text-slate-500">Tải CSV/XLSX để xem thống kê mô tả, phân bố, xu hướng, so sánh, cơ cấu và tương quan dữ liệu.</p>
          </div>
        </div>
      </header>

      <label
        aria-busy={isLoading}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isLoading) setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          if (!isLoading) void loadFile(event.dataTransfer.files[0]);
        }}
        className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2 ${
          isDragging
            ? "border-indigo-500 bg-indigo-50"
            : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40"
        } ${isLoading ? "cursor-wait opacity-80" : ""}`}
        aria-describedby="data-analysis-upload-help"
      >
        {isLoading ? <Loader2 className="animate-spin text-indigo-600" size={24} /> : <Upload className="text-indigo-600" size={24} />}
        <span className="font-semibold text-slate-800">
          {isLoading ? "Đang đọc và phân tích tệp..." : isDragging ? "Thả tệp để bắt đầu phân tích" : "Chọn hoặc kéo-thả tệp CSV/XLSX"}
        </span>
        <span id="data-analysis-upload-help" className="text-xs text-slate-500">
          Tối đa 10 MiB, 10.000 dòng và 100 cột. Tệp được phân tích ngay trên trình duyệt.
        </span>
        <input
          aria-label="Chọn tệp CSV hoặc XLSX"
          className="sr-only"
          type="file"
          accept=".csv,.xlsx"
          disabled={isLoading}
          onChange={handleFileInput}
        />
      </label>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {isLoading && <p role="status" aria-live="polite" className="text-sm text-indigo-700">Đang xử lý cục bộ; hãy đợi trong giây lát.</p>}
      {fileName && table && (
        <>
          <div role="status" className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-slate-700">
            <FileSpreadsheet size={16} className="shrink-0 text-emerald-600" />
            <span className="min-w-0 flex-1 break-all font-medium">{fileName}</span>
            <span className="text-slate-500">{table.rows.length.toLocaleString()} dòng · {table.columns.length} cột</span>
            <button
              type="button"
              onClick={clearDataset}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
              aria-label="Xóa dữ liệu đang phân tích"
            >
              <X size={14} /> Xóa
            </button>
          </div>

          <details className="rounded-xl border border-slate-200 bg-white">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
              Xem trước dữ liệu (5 dòng đầu)
            </summary>
            <div className="max-h-72 overflow-auto border-t border-slate-200">
              <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column.key} scope="col" className="whitespace-nowrap border-b border-slate-200 px-3 py-2 font-semibold">
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 5).map((row, rowIndex) => (
                    <tr key={rowIndex} className="odd:bg-white even:bg-slate-50">
                      {table.columns.map((column) => (
                        <td key={column.key} className="max-w-64 truncate border-b border-slate-100 px-3 py-2 text-slate-700" title={String(row[column.key] ?? "")}>
                          {row[column.key] === null ? <span className="text-slate-400">—</span> : String(row[column.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-semibold text-slate-700">
              Cột giá trị Y
              <select
                aria-label="Cột giá trị Y"
                value={selectedY}
                onChange={(event) => {
                  setSelectedY(event.target.value);
                  if (event.target.value === selectedX) {
                    setSelectedX("");
                    setAggregation("rows");
                  }
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
              >
                <option value="">Không chọn (chỉ đếm nhóm)</option>
                {numericColumns.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Trục X / cột nhóm
              <select
                aria-label="Trục X hoặc cột nhóm"
                value={selectedX}
                onChange={(event) => {
                  setSelectedX(event.target.value);
                  if (!event.target.value) setAggregation("rows");
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
              >
                <option value="">Chỉ số mẫu</option>
                {table.columns.filter((column) => column.key !== selectedY).map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Cách tổng hợp
              <select
                aria-label="Cách tổng hợp dữ liệu"
                value={aggregation}
                onChange={(event) => {
                  const nextAggregation = event.target.value as "rows" | GroupAggregation;
                  setAggregation(nextAggregation);
                  setChartType(nextAggregation === "rows" ? "line" : "bar");
                }}
                disabled={!selectedX}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 disabled:bg-slate-100"
              >
                <option value="rows" disabled={!selectedY}>Theo từng dòng</option>
                <option value="count">Đếm số dòng theo nhóm</option>
                <option value="sum" disabled={!selectedY}>Tổng giá trị theo nhóm</option>
                <option value="average" disabled={!selectedY}>Trung bình theo nhóm</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Kiểu biểu đồ dữ liệu
              <select aria-label="Kiểu biểu đồ dữ liệu" value={activeChartType} onChange={(event) => setChartType(event.target.value as typeof chartType)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
                <option value="line">Đường</option>
                <option value="area">Vùng</option>
                <option value="bar">Cột</option>
                <option value="horizontalBar">Thanh ngang</option>
                <option value="pie" disabled={!canUsePieChart}>Tròn (cơ cấu)</option>
                <option value="donut" disabled={!canUsePieChart}>Vành khuyên</option>
                <option value="scatter" disabled={!canUseScatterChart}>Phân tán (tương quan)</option>
                <option value="boxPlot" disabled={!canUseBoxPlot}>Hộp (Box plot)</option>
              </select>
            </label>
            {selectedY && <label className="text-sm font-semibold text-slate-700">
              Tần số lấy mẫu FFT (Hz)
              <input
                type="number"
                min="0"
                step="any"
                value={sampleRate}
                onChange={(event) => setSampleRate(event.target.value)}
                placeholder={sampleRateFromX ? sampleRateFromX.toPrecision(6) : "Nhập tần số"}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
              />
            </label>}
          </div>

          {canRenderChart ? (
            <>
              {numericSummary && (
                <section aria-label={`Thống kê mô tả: ${table.columns.find((column) => column.key === selectedY)?.label || ""}`} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                  {[
                    ["Mẫu hợp lệ", numericSummary.count],
                    ["Thiếu / không hợp lệ", numericSummary.missing],
                    ["Trung bình", numericSummary.mean],
                    ["Trung vị", numericSummary.median],
                    ["Nhỏ nhất", numericSummary.minimum],
                    ["Lớn nhất", numericSummary.maximum],
                    ["Độ lệch chuẩn", numericSummary.standardDeviation],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-xs font-medium text-slate-500">{label}</p>
                      <p className="mt-1 break-words text-lg font-bold text-slate-900">
                        {typeof value === "number" ? value.toLocaleString("vi-VN", { maximumFractionDigits: 3 }) : value}
                      </p>
                    </div>
                  ))}
                </section>
              )}

              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-bold text-slate-800">
                    {aggregation === "count"
                      ? `Số dòng theo nhóm ${table.columns.find((column) => column.key === selectedX)?.label || ""}`
                      : `Biểu đồ ${aggregation === "rows" ? "theo dòng" : "nhóm"}: ${table.columns.find((column) => column.key === selectedY)?.label || ""}`}
                  </h3>
                  <span className="text-xs text-slate-500">
                    {aggregation === "rows"
                      ? `Hiển thị ${chartData.rows.length.toLocaleString()} / ${table.rows.length.toLocaleString()} điểm; thống kê dùng toàn bộ dữ liệu.`
                      : `${chartData.rows.length} nhóm; phần còn lại được gộp vào “Khác”.${missingCategoryCount ? ` Bỏ qua ${missingCategoryCount} dòng thiếu nhóm.` : ""}`}
                  </span>
                </div>
                <div className="h-72 min-w-0 w-full" aria-label="Biểu đồ phân tích" role="region">
                  <ResponsiveContainer>
                    {activeChartType === "boxPlot" && boxPlotSummary ? (
                      <svg viewBox="0 0 640 100" role="img" aria-label="Biểu đồ hộp: min, Q1, trung vị, Q3, max" className="h-full w-full">
                        <line x1={boxPlotX(boxPlotSummary.minimum)} x2={boxPlotX(boxPlotSummary.firstQuartile)} y1="50" y2="50" stroke="#64748b" strokeWidth="2" />
                        <line x1={boxPlotX(boxPlotSummary.thirdQuartile)} x2={boxPlotX(boxPlotSummary.maximum)} y1="50" y2="50" stroke="#64748b" strokeWidth="2" />
                        <line x1={boxPlotX(boxPlotSummary.minimum)} x2={boxPlotX(boxPlotSummary.minimum)} y1="38" y2="62" stroke="#64748b" strokeWidth="2" />
                        <line x1={boxPlotX(boxPlotSummary.maximum)} x2={boxPlotX(boxPlotSummary.maximum)} y1="38" y2="62" stroke="#64748b" strokeWidth="2" />
                        <rect x={boxPlotX(boxPlotSummary.firstQuartile)} y="25" width={Math.max(1, boxPlotX(boxPlotSummary.thirdQuartile) - boxPlotX(boxPlotSummary.firstQuartile))} height="50" rx="4" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="2" />
                        <line x1={boxPlotX(boxPlotSummary.median)} x2={boxPlotX(boxPlotSummary.median)} y1="25" y2="75" stroke="#312e81" strokeWidth="3" />
                      </svg>
                    ) : activeChartType === "pie" || activeChartType === "donut" ? (
                      <PieChart>
                        <Tooltip />
                        <Legend />
                        <Pie
                          data={chartData.rows}
                          dataKey={chartData.yKey}
                          nameKey={chartData.xKey}
                          cx="50%"
                          cy="50%"
                          outerRadius={92}
                          innerRadius={activeChartType === "donut" ? 56 : 0}
                        >
                          {chartData.rows.map((row, index) => (
                            <Cell key={String(row[chartData.xKey])} fill={["#4f46e5", "#0891b2", "#059669", "#d97706", "#e11d48", "#7c3aed"][index % 6]} />
                          ))}
                        </Pie>
                      </PieChart>
                    ) : activeChartType === "scatter" ? (
                      <ScatterChart>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" dataKey={chartData.xKey} name={selectedX ? table.columns.find((column) => column.key === selectedX)?.label : "Chỉ số mẫu"} />
                        <YAxis type="number" dataKey={chartData.yKey} name={table.columns.find((column) => column.key === selectedY)?.label} />
                        <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                        <Scatter data={scatterData} fill="#4f46e5" />
                      </ScatterChart>
                    ) : (
                      <Chart data={chartData.rows} layout={activeChartType === "horizontalBar" ? "vertical" : "horizontal"}>
                        <CartesianGrid strokeDasharray="3 3" />
                        {activeChartType === "horizontalBar" ? (
                          <>
                            <XAxis type="number" dataKey={chartData.yKey} />
                            <YAxis
                              type="category"
                              dataKey={chartData.xKey}
                              width={110}
                              tick={{ fontSize: 11 }}
                              tickFormatter={(value: string | number) => {
                                const label = String(value);
                                return label.length > 18 ? `${label.slice(0, 17)}…` : label;
                              }}
                            />
                          </>
                        ) : (
                          <>
                            <XAxis
                              dataKey={chartData.xKey}
                              interval={Math.max(0, Math.ceil(chartData.rows.length / 8) - 1)}
                              tick={{ fontSize: 11 }}
                              tickFormatter={(value: string | number) => {
                                const label = String(value);
                                return aggregation !== "rows" && label.length > 16
                                  ? `${label.slice(0, 15)}…`
                                  : label;
                              }}
                            />
                            <YAxis />
                          </>
                        )}
                        <Tooltip />
                        {activeChartType === "area"
                          ? <Area dataKey={chartData.yKey} name="Giá trị" stroke="#4f46e5" fill="#c7d2fe" connectNulls={false} />
                          : activeChartType === "bar" || activeChartType === "horizontalBar"
                            ? <Bar dataKey={chartData.yKey} name="Giá trị" fill="#4f46e5" />
                            : <Line dataKey={chartData.yKey} name="Giá trị" stroke="#4f46e5" dot={false} connectNulls={false} />}
                      </Chart>
                    )}
                  </ResponsiveContainer>
                </div>
                {activeChartType === "boxPlot" && boxPlotSummary && (
                  <dl aria-label="Năm số của biểu đồ hộp" className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-5">
                    {[
                      ["Tối thiểu", boxPlotSummary.minimum],
                      ["Q1", boxPlotSummary.firstQuartile],
                      ["Trung vị", boxPlotSummary.median],
                      ["Q3", boxPlotSummary.thirdQuartile],
                      ["Tối đa", boxPlotSummary.maximum],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="mt-1 font-semibold text-slate-800">
                          {typeof value === "number" ? value.toLocaleString("vi-VN", { maximumFractionDigits: 3 }) : value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {selectedY && <>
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
              </>}
            </>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              {numericColumns.length
                ? "Hãy chọn cột số để phân tích hoặc chọn cột X và cách tổng hợp để xem biểu đồ nhóm."
                : "Không tìm thấy cột số để thống kê; hãy chọn cột phân loại ở trục X và chế độ đếm nhóm."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
