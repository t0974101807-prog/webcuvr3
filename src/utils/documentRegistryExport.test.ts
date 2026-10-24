import assert from "node:assert/strict";
import JSZip from "jszip";
import { test } from "node:test";
import { Packer } from "docx";
import { DEFAULT_BRAND_IDENTITY } from "./brandIdentity";
import {
  createDocumentRegistryOfficialWordBlob,
  createDocumentRegistryWordDocument,
} from "./documentRegistryExport";

test("exports registry metadata as a branded Word extract without implying full legal text", async () => {
  const document = createDocumentRegistryWordDocument({
    registrationNumber: "0001/2026/HDDVPL-ADL",
    numberingYear: 2026,
    typeName: "Hợp đồng dịch vụ pháp lý",
    documentDate: "2026-06-12",
    registeredAt: "2026-06-12T03:00:00.000Z",
    title: "Hợp đồng tư vấn doanh nghiệp",
    caseId: "case-42",
    customerName: "Công ty Ánh Dương",
    branch: "Hà Nội",
    drafterName: "Luật sư 12",
    responsibleName: "Luật sư 12",
    signerName: "Nguyễn Văn A",
    status: "REGISTERED",
    notes: "Bản ghi metadata",
  }, DEFAULT_BRAND_IDENTITY, "2026-06-12T04:00:00.000Z", "Nguyễn Văn B");
  const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
  const xml = await archive.file("word/document.xml")?.async("string");

  assert.ok(xml);
  for (const expected of [
    DEFAULT_BRAND_IDENTITY.companyName,
    "TRÍCH LỤC SỔ ĐĂNG KÝ VĂN BẢN",
    "0001/2026/HDDVPL-ADL",
    "Hợp đồng tư vấn doanh nghiệp",
    "case-42",
    "Nguyễn Văn B",
    "không thay thế toàn văn",
  ]) {
    assert.ok(xml.includes(expected), `Word output should include ${expected}`);
  }
});

test("exports registered content with the selected page layout to Word", async () => {
  const file = await createDocumentRegistryOfficialWordBlob({
    registrationNumber: "0001/2026/HDDVPL-ADL",
    numberingYear: 2026,
    typeName: "Hợp đồng dịch vụ pháp lý",
    documentDate: "2026-06-12",
    registeredAt: "2026-06-12T03:00:00.000Z",
    title: "Hợp đồng tư vấn doanh nghiệp",
    caseId: null,
    customerName: "",
    branch: "Hà Nội",
    signerName: "Nguyễn Văn A",
    status: "REGISTERED",
    notes: "",
    content: "Điều 1. Phạm vi dịch vụ.\nBên A sử dụng dịch vụ pháp lý.",
    fontSize: 14,
    pageSize: "LETTER",
    pageOrientation: "landscape",
    pageMarginMm: 20,
  }, DEFAULT_BRAND_IDENTITY);
  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await archive.file("word/document.xml")?.async("string");
  const styles = await archive.file("word/styles.xml")?.async("string");

  assert.ok(xml?.includes("Hợp đồng tư vấn doanh nghiệp"));
  assert.ok(xml?.includes("Điều 1. Phạm vi dịch vụ."));
  assert.ok(xml?.includes("Bên A sử dụng dịch vụ pháp lý."));
  assert.match(xml || "", /w:orient="landscape"/);
  assert.match(xml || "", /w:w="15817" w:h="12246" w:orient="landscape"/);
  assert.match(xml || "", /w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/);
  assert.match(styles || "", /w:sz w:val="28"/);
});
