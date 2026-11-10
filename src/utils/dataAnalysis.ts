export type AnalysisCell = string | number | null;

export interface AnalysisColumn {
  key: string;
  label: string;
}

export interface AnalysisTable {
  columns: AnalysisColumn[];
  rows: Array<Record<string, AnalysisCell>>;
}

export interface NumericSummary {
  count: number;
  missing: number;
  mean: number;
  median: number;
  minimum: number;
  maximum: number;
  standardDeviation: number;
}

export interface BoxPlotSummary {
  minimum: number;
  firstQuartile: number;
  median: number;
  thirdQuartile: number;
  maximum: number;
}

export type GroupAggregation = "count" | "sum" | "average";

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
    const value = numericCellValue(row[key]);
    return value === undefined ? [] : [value];
  });
}

function numericCellValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function summarizeNumericColumn(rows: AnalysisTable["rows"], key: string): NumericSummary | null {
  const values = numericValues(rows, key);
  if (!values.length) return null;

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;

  return {
    count: values.length,
    missing: rows.length - values.length,
    mean,
    median,
    minimum: sorted[0],
    maximum: sorted[sorted.length - 1],
    standardDeviation: Math.sqrt(variance),
  };
}

export function calculateBoxPlot(values: readonly number[]): BoxPlotSummary | null {
  const sorted = values.filter(Number.isFinite).sort((left, right) => left - right);
  if (!sorted.length) return null;

  const medianOf = (items: readonly number[]) => {
    const middle = Math.floor(items.length / 2);
    return items.length % 2
      ? items[middle]
      : (items[middle - 1] + items[middle]) / 2;
  };
  const middle = Math.floor(sorted.length / 2);
  const lowerHalf = sorted.slice(0, middle);
  const upperHalf = sorted.slice(Math.ceil(sorted.length / 2));

  return {
    minimum: sorted[0],
    firstQuartile: lowerHalf.length ? medianOf(lowerHalf) : sorted[0],
    median: medianOf(sorted),
    thirdQuartile: upperHalf.length ? medianOf(upperHalf) : sorted[0],
    maximum: sorted[sorted.length - 1],
  };
}

export function chooseDefaultCategoryColumn(table: AnalysisTable): AnalysisColumn | undefined {
  return table.columns.find((column) => {
    if (numericValues(table.rows, column.key).length) return false;
    const categories = new Set(
      table.rows.map((row) => row[column.key]).filter((value): value is string | number => value !== null),
    );
    return categories.size >= 2 && categories.size <= 50;
  });
}

export function aggregateRowsByCategory(
  rows: AnalysisTable["rows"],
  categoryKey: string,
  valueKey: string,
  aggregation: GroupAggregation,
  maxCategories = 50,
): Array<{ category: string; value: number; count: number }> {
  if (!Number.isInteger(maxCategories) || maxCategories < 2) {
    throw new Error("Số nhóm tối đa phải lớn hơn hoặc bằng 2.");
  }
  const groups = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const rawCategory = row[categoryKey];
    if (rawCategory === null || rawCategory === undefined || !String(rawCategory).trim()) continue;
    const category = String(rawCategory);
    const group = groups.get(category) || { sum: 0, count: 0 };
    const value = numericCellValue(row[valueKey]);
    if (aggregation === "count") {
      group.count += 1;
    } else if (value !== undefined) {
      group.sum += value;
      group.count += 1;
    }
    groups.set(category, group);
  }

  const sortedGroups = Array.from(groups, ([category, group]) => ({
    category,
    count: group.count,
    value: aggregation === "count"
      ? group.count
      : aggregation === "average"
        ? group.count ? group.sum / group.count : 0
        : group.sum,
  })).filter((group) => aggregation === "count" || group.count > 0)
    .sort((left, right) => right.value - left.value || left.category.localeCompare(right.category));
  if (sortedGroups.length <= maxCategories) return sortedGroups;

  const visibleGroups = sortedGroups.slice(0, maxCategories - 1);
  const remaining = sortedGroups.slice(maxCategories - 1);
  const count = remaining.reduce((sum, group) => sum + group.count, 0);
  const value = aggregation === "average"
    ? remaining.reduce((sum, group) => sum + group.value * group.count, 0) / count
    : remaining.reduce((sum, group) => sum + group.value, 0);
  visibleGroups.push({ category: "Khác (các nhóm còn lại)", value, count });
  return visibleGroups;
}

export function downsampleChartRows<T extends Record<string, unknown>>(
  rows: readonly T[],
  valueKey: string,
  maxPoints = 1200,
): T[] {
  if (!Number.isInteger(maxPoints) || maxPoints < 2) {
    throw new Error("Giới hạn điểm biểu đồ phải tối thiểu là 2.");
  }
  if (rows.length <= maxPoints) return [...rows];
  if (maxPoints === 2) return [rows[0], rows[rows.length - 1]];
  if (maxPoints === 3) {
    let maximumIndex = -1;
    for (let index = 2; index < rows.length - 1; index += 1) {
      const value = numericCellValue(rows[index][valueKey]);
      if (value !== undefined
        && (maximumIndex === -1 || value > Number(rows[maximumIndex][valueKey]))) {
        maximumIndex = index;
      }
    }
    if (maximumIndex === -1) maximumIndex = Math.floor(rows.length / 2);
    return [rows[0], rows[maximumIndex], rows[rows.length - 1]];
  }

  const bucketCount = Math.max(1, Math.floor((maxPoints - 2) / 2));
  const interiorLength = rows.length - 2;
  const selected = new Set<number>([0, rows.length - 1]);
  for (let bucket = 0; bucket < bucketCount; bucket += 1) {
    const start = 1 + Math.floor((bucket * interiorLength) / bucketCount);
    const end = 1 + Math.floor(((bucket + 1) * interiorLength) / bucketCount);
    let minimumIndex = -1;
    let maximumIndex = -1;
    for (let index = start; index < end; index += 1) {
      const value = numericCellValue(rows[index][valueKey]);
      if (value === undefined) continue;
      if (minimumIndex === -1) minimumIndex = index;
      if (maximumIndex === -1) maximumIndex = index;
      if (value < Number(rows[minimumIndex][valueKey])) minimumIndex = index;
      if (value > Number(rows[maximumIndex][valueKey])) maximumIndex = index;
    }
    if (minimumIndex === -1) {
      const firstBucketRow = start - 1;
      selected.add(firstBucketRow);
      continue;
    }
    selected.add(minimumIndex);
    selected.add(maximumIndex);
  }

  return Array.from(selected).sort((left, right) => left - right).map((index) => rows[index]);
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
