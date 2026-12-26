import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { createMeetingMinutesDocx } from "./meetingMinutesDocx";

test("creates a Vietnamese meeting minutes DOCX with review metadata", async () => {
  const blob = await createMeetingMinutesDocx({
    title: "Biên bản họp xử lý tranh chấp",
    sourceFilename: "hop-hop.txt",
    createdAt: "2026-12-25",
    content: "Chủ tọa: Nguyễn Văn A\nNội dung: Thống nhất kế hoạch tiếp theo.",
  });

  assert.ok(blob.size > 1000);
  const zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));
  const documentXml = await zip.file("word/document.xml")?.async("string");
  assert.ok(documentXml);
  assert.match(documentXml, /BIÊN BẢN CUỘC HỌP|BIÊN BẢN HỌP XỬ LÝ TRANH CHẤP/i);
  assert.match(documentXml, /Thống nhất kế hoạch tiếp theo/i);
  assert.match(documentXml, /Người lập biên bản/i);
});
