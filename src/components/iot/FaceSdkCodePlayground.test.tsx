import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { buildFaceSdkExample, FaceSdkCodePlayground } from "./FaceSdkCodePlayground";

test("generates SDK examples using the configured face and verification thresholds", () => {
  const cpp = buildFaceSdkExample("cpp", {
    minFaceSize: 48,
    confidenceThreshold: 83,
    livenessThreshold: 91,
  });
  const wasm = buildFaceSdkExample("wasm", {
    minFaceSize: 48,
    confidenceThreshold: 83,
    livenessThreshold: 91,
  });

  assert.match(cpp, /SetMinFaceSize\(48\)/);
  assert.match(cpp, /score > 83 \/ 100\.0f/);
  assert.match(wasm, /liveness > 91/);
  assert.match(wasm, /match > 83/);
});

test("renders accessible language choices and the selected SDK example", () => {
  const markup = renderToStaticMarkup(
    <FaceSdkCodePlayground
      language="python"
      minFaceSize={48}
      confidenceThreshold={83}
      livenessThreshold={91}
      onLanguageChange={() => {}}
    />,
  );

  assert.match(markup, /aria-pressed="true"/);
  assert.match(markup, /aria-label="Copy FaceID SDK example"/);
  assert.match(markup, /sdk\.set_parameter/);
  assert.match(markup, /min_face_size/);
});
