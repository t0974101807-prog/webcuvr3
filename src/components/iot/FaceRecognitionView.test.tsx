import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { FaceRecognitionView } from "./FaceRecognitionView";

test("shows real face scan events and an explicit unconfigured profile state", () => {
  const markup = renderToStaticMarkup(
    <FaceRecognitionView
      language="vi"
      minFaceSize={40}
      confidenceThreshold={75}
      livenessThreshold={85}
      sdkLanguage="wasm"
      logs={[{ id: "attendance-1", time: "09:15", name: "Nguyễn An", match: 96 }]}
      onMinFaceSizeChange={() => {}}
      onConfidenceThresholdChange={() => {}}
      onLivenessThresholdChange={() => {}}
      onSdkLanguageChange={() => {}}
    />,
  );

  assert.match(markup, /Nhật ký quét khuôn mặt thời gian thực/);
  assert.match(markup, /Nguyễn An/);
  assert.match(markup, /96%/);
  assert.match(markup, /Kho template khuôn mặt chưa được cấu hình/);
  assert.match(markup, /role="status"/);
  assert.doesNotMatch(markup, /Đăng ký thành công/);
});

test("shows an empty scan state when no face attendance events exist", () => {
  const markup = renderToStaticMarkup(
    <FaceRecognitionView
      language="en"
      minFaceSize={40}
      confidenceThreshold={75}
      livenessThreshold={85}
      sdkLanguage="wasm"
      logs={[]}
      onMinFaceSizeChange={() => {}}
      onConfidenceThresholdChange={() => {}}
      onLivenessThresholdChange={() => {}}
      onSdkLanguageChange={() => {}}
    />,
  );

  assert.match(markup, /No face scan events have been reported/);
});
