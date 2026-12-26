import assert from "node:assert/strict";
import { test } from "node:test";
import React, { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ERPRecordHeader from "./ERPRecordHeader";

test("the record header orders add-record before import and labels view controls", () => {
  const markup = renderToStaticMarkup(
    React.createElement(ERPRecordHeader, {
      language: "vi",
      t: { addRecord: "Thêm mới", importExcel: "Nhập Excel" },
      viewMode: "grid",
      setViewMode: () => {},
      canViewAll: false,
      fileInputRef: createRef<HTMLInputElement>(),
      handleImport: () => {},
      handleExport: () => {},
      handleExportCSV: () => {},
      records: [],
      setEditingRecord: () => {},
      setFormData: () => {},
      setShowAddRecord: () => {},
      setShowCccdScanner: () => {},
    })
  );

  assert.ok(markup.indexOf("Thêm mới") < markup.indexOf("Nhập Excel"));
  assert.match(markup, /aria-label="Dạng lưới"/);
  assert.match(markup, /aria-label="Dạng danh sách"/);
  assert.match(markup, /aria-pressed="true"/);
});
