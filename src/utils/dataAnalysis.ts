export type AnalysisCell = string | number | null;

export interface AnalysisColumn {
  key: string;
  label: string;
}

export interface AnalysisTable {
  columns: AnalysisColumn[];
  rows: Array<Record<string, AnalysisCell>>;
}

export interface SpectrumPoint {
  frequency: number;
  magnitude: number;
}

export function normalizeWorksheetRows(input: readonly unknown[][]): AnalysisTable {
  if (input.length < 2) {
    throw new Error("Tệp cần có một dòng tiêu đề và ít nhất một dòng dữ liệu.");
  }
  if (input.length > 10_001) {
    throw new Error("Tệp vượt giới hạn 10.000 dòng dữ liệu.");
  }

  const header = input[0].slice(0, 100);
  if (!header.length) throw new Error("Không tìm thấy cột dữ liệu.");

  const labels = new Map<string, number>();
  const columns = header.map((value, index) => {
    const baseLabel = String(value ?? "").trim() || `Cột ${index + 1}`;
    const occurrence = (labels.get(baseLabel) || 0) + 1;
    labels.set(baseLabel, occurrence);
    return {
      key: `column_${index}`,
      label: occurrence === 1 ? baseLabel : `${baseLabel} (${occurrence})`,
    };
  });

  const rows = input.slice(1).map((row) => {
    const record: Record<string, AnalysisCell> = {};
    for (let index = 0; index < columns.length; index += 1) {
      const value = row[index];
      record[columns[index].key] = value instanceof Date
        ? value.toISOString()
        : typeof value === "number" && Number.isFinite(value)
          ? value
          : typeof value === "string"
            ? value.trim() || null
            : typeof value === "boolean"
              ? String(value)
              : null;
    }
    return record;
  });

  return { columns, rows };
}

export function numericValues(rows: AnalysisTable["rows"], key: string): number[] {
  return rows.flatMap((row) => {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return [value];
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return [parsed];
    }
    return [];
  });
}

export function chooseDefaultAnalysisColumns(table: AnalysisTable): { x: string; y: string } {
  const numericColumns = table.columns.filter(
    (column) => numericValues(table.rows, column.key).length > 0,
  );
  const timeColumn = numericColumns.find((column) =>
    /time|timestamp|elapsed|thời gian|thời điểm|thoi gian|thoi diem/i.test(column.label)
    && numericValues(table.rows, column.key).length === table.rows.length,
  );
  const valueColumn = numericColumns.find((column) => column.key !== timeColumn?.key)
    || numericColumns[0];

  return {
    x: timeColumn && timeColumn.key !== valueColumn?.key ? timeColumn.key : "",
    y: valueColumn?.key || "",
  };
}

export function deriveUniformSampleRate(values: readonly number[]): number | null {
  if (values.length < 2 || values.some((value) => !Number.isFinite(value))) return null;
  const intervals = values.slice(1).map((value, index) => value - values[index]);
  const interval = intervals[0];
  if (interval <= 0 || intervals.some((step) => step <= 0)) return null;
  const tolerance = Math.max(1e-9, Math.abs(interval) * 1e-4);
  if (intervals.some((step) => Math.abs(step - interval) > tolerance)) return null;
  return 1 / interval;
}

export function calculateHistogram(values: readonly number[], binCount: number): Array<{ bin: string; count: number }> {
  if (!Number.isInteger(binCount) || binCount < 2 || binCount > 100) {
    throw new Error("Số khoảng histogram phải nằm trong khoảng 2 đến 100.");
  }
  const finite = values.filter(Number.isFinite);
  if (!finite.length) throw new Error("Cột đã chọn không có giá trị số hợp lệ.");

  const minimum = Math.min(...finite);
  const maximum = Math.max(...finite);
  const width = maximum === minimum ? 1 : (maximum - minimum) / binCount;
  const counts = Array.from({ length: binCount }, () => 0);
  for (const value of finite) {
    const index = maximum === minimum
      ? 0
      : Math.min(binCount - 1, Math.floor((value - minimum) / width));
    counts[index] += 1;
  }

  return counts.map((count, index) => {
    const start = minimum + index * width;
    const end = index === binCount - 1 ? maximum : minimum + (index + 1) * width;
    return { bin: `${start.toPrecision(4)}–${end.toPrecision(4)}`, count };
  });
}

export function calculateSpectrum(values: readonly number[], sampleRateHz: number): SpectrumPoint[] {
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) {
    throw new Error("Tần số lấy mẫu phải lớn hơn 0 Hz.");
  }
  if (values.length < 8 || values.some((value) => !Number.isFinite(value))) {
    throw new Error("FFT cần ít nhất 8 mẫu số hợp lệ liên tiếp.");
  }

  const sampleCount = values.length;
  let size = 1;
  while (size < sampleCount) size *= 2;
  if (size > 8192) {
    throw new Error("FFT giới hạn tối đa 8.192 điểm dữ liệu.");
  }

  const mean = values.reduce((sum, value) => sum + value, 0) / sampleCount;
  const real = new Array<number>(size).fill(0);
  const imaginary = new Array<number>(size).fill(0);
  let windowSum = 0;
  for (let index = 0; index < sampleCount; index += 1) {
    const window = sampleCount === 1
      ? 1
      : 0.5 * (1 - Math.cos((2 * Math.PI * index) / (sampleCount - 1)));
    real[index] = (values[index] - mean) * window;
    windowSum += window;
  }

  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
      [imaginary[index], imaginary[reversed]] = [imaginary[reversed], imaginary[index]];
    }
  }

  for (let span = 2; span <= size; span *= 2) {
    const angle = (-2 * Math.PI) / span;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    for (let offset = 0; offset < size; offset += span) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      for (let index = 0; index < span / 2; index += 1) {
        const even = offset + index;
        const odd = even + span / 2;
        const oddReal = real[odd] * twiddleReal - imaginary[odd] * twiddleImaginary;
        const oddImaginary = real[odd] * twiddleImaginary + imaginary[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imaginary[odd] = imaginary[even] - oddImaginary;
        real[even] += oddReal;
        imaginary[even] += oddImaginary;
        const nextTwiddleReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextTwiddleReal;
      }
    }
  }

  return Array.from({ length: Math.floor(size / 2) + 1 }, (_, index) => {
    const edgeBin = index === 0 || index === size / 2;
    const scale = (edgeBin ? 1 : 2) / windowSum;
    return {
      frequency: (index * sampleRateHz) / size,
      magnitude: Math.hypot(real[index], imaginary[index]) * scale,
    };
  });
}
