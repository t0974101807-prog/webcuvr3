import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "@e965/xlsx";
import {
  calculateHistogram,
  calculateSpectrum,
  chooseDefaultAnalysisColumns,
  deriveUniformSampleRate,
  normalizeWorksheetRows,
  numericValues,
} from "./dataAnalysis";

test("normalizes tabular rows with unique labels and keeps only usable cell values", () => {
  const table = normalizeWorksheetRows([
    ["Time", "Value", "Value"],
    [0, 2, "3"],
    [1, Number.NaN, true],
  ]);

  assert.deepEqual(table.columns.map((column) => column.label), ["Time", "Value", "Value (2)"]);
  assert.deepEqual(table.rows[1], { column_0: 1, column_1: null, column_2: "true" });
  assert.deepEqual(numericValues(table.rows, "column_2"), [3]);
});

test("rejects missing data and row-limit overflow", () => {
  assert.throws(() => normalizeWorksheetRows([["Only header"]]), /ít nhất một dòng dữ liệu/);
  assert.throws(() => normalizeWorksheetRows(Array.from({ length: 10_002 }, () => ["x"])), /10.000 dòng/);
});

test("parses CSV and XLSX workbooks into the same analysis table shape", () => {
  const csvWorkbook = XLSX.read("Time,Signal\n0,1\n1,2", { type: "string" });
  const csvRows = XLSX.utils.sheet_to_json<unknown[]>(csvWorkbook.Sheets[csvWorkbook.SheetNames[0]], {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });
  const csvTable = normalizeWorksheetRows(csvRows);
  assert.deepEqual(numericValues(csvTable.rows, "column_1"), [1, 2]);

  const xlsxWorkbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(xlsxWorkbook, XLSX.utils.aoa_to_sheet([
    ["Time", "Signal"],
    [0, 3],
    [1, 4],
  ]), "Data");
  const workbookBytes = XLSX.write(xlsxWorkbook, { bookType: "xlsx", type: "buffer" });
  const reopenedWorkbook = XLSX.read(workbookBytes, { type: "buffer" });
  const xlsxRows = XLSX.utils.sheet_to_json<unknown[]>(reopenedWorkbook.Sheets.Data, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });
  const xlsxTable = normalizeWorksheetRows(xlsxRows);
  assert.deepEqual(numericValues(xlsxTable.rows, "column_1"), [3, 4]);
});

test("chooses a measured value column and complete time column by default", () => {
  const table = normalizeWorksheetRows([
    ["time (s)", "signal", "reference"],
    [0, 2, 10],
    [0.5, 3, 11],
  ]);

  assert.deepEqual(chooseDefaultAnalysisColumns(table), { x: "column_0", y: "column_1" });
});

test("falls back to the first numeric column when no usable time column exists", () => {
  const table = normalizeWorksheetRows([
    ["index", "signal", "elapsed time"],
    [1, 2, 0],
    [2, 3, null],
  ]);

  assert.deepEqual(chooseDefaultAnalysisColumns(table), { x: "", y: "column_0" });
});

test("derives a sampling rate only for strictly increasing uniform samples", () => {
  assert.equal(deriveUniformSampleRate([0, 0.5, 1, 1.5]), 2);
  assert.equal(deriveUniformSampleRate([0, 0.5, 1.2]), null);
  assert.equal(deriveUniformSampleRate([1, 0.5, 0]), null);
});

test("histogram includes every finite value and handles constant series", () => {
  const bins = calculateHistogram([-2, -1, 0, 1, 2], 5);
  assert.equal(bins.reduce((sum, bin) => sum + bin.count, 0), 5);
  assert.deepEqual(calculateHistogram([4, 4], 4).map((bin) => bin.count), [2, 0, 0, 0]);
});

test("FFT identifies the frequency and amplitude of a sampled sine wave", () => {
  const samples = Array.from({ length: 64 }, (_, index) => 3 + 2 * Math.sin((2 * Math.PI * 8 * index) / 64));
  const spectrum = calculateSpectrum(samples, 64);
  const peak = spectrum.slice(1).reduce((best, point) => point.magnitude > best.magnitude ? point : best);
  assert.equal(peak.frequency, 8);
  assert.ok(Math.abs(peak.magnitude - 2) < 0.01);
});

test("FFT rejects invalid sample rate and too few samples", () => {
  assert.throws(() => calculateSpectrum([1, 2, 3, 4, 5, 6, 7], 1), /ít nhất 8 mẫu/);
  assert.throws(() => calculateSpectrum(Array(8).fill(1), 0), /lớn hơn 0 Hz/);
});
