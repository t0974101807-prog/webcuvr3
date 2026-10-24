import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { FaceRecognitionSettings } from "./FaceRecognitionSettings";

test("renders labeled FaceID thresholds with their configured values", () => {
  const markup = renderToStaticMarkup(
    <FaceRecognitionSettings
      language="vi"
      minFaceSize={40}
      confidenceThreshold={75}
      livenessThreshold={85}
      onMinFaceSizeChange={() => {}}
      onConfidenceThresholdChange={() => {}}
      onLivenessThresholdChange={() => {}}
    />,
  );

  assert.match(markup, /id="face-min-size"/);
  assert.match(markup, /for="face-min-size"/);
  assert.match(markup, /Kích thước khuôn mặt tối thiểu/);
  assert.match(markup, /40 px/);
  assert.match(markup, /75%/);
  assert.match(markup, /85%/);
  assert.match(markup, /Độ trễ: Chưa đo/);
});

test("uses the English latency label when the page language is English", () => {
  const markup = renderToStaticMarkup(
    <FaceRecognitionSettings
      language="en"
      minFaceSize={40}
      confidenceThreshold={75}
      livenessThreshold={85}
      onMinFaceSizeChange={() => {}}
      onConfidenceThresholdChange={() => {}}
      onLivenessThresholdChange={() => {}}
    />,
  );

  assert.match(markup, /Latency: not measured/);
});
