import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasMalformedBinaryAiAttachments,
  getProvidersSupportingBinaryAttachments,
  hasBinaryAiAttachments,
} from "./aiProviderSupport";

const providers = [
  { name: "OpenAI", provider_type: "openai" },
  { name: "Claude", provider_type: "claude" },
  { name: "Gemini", provider_type: "gemini" },
];

test("text-extracted attachments remain eligible for every configured provider", () => {
  const candidates = getProvidersSupportingBinaryAttachments(providers, []);

  assert.deepEqual(candidates, providers);
  assert.equal(hasBinaryAiAttachments([]), false);
});

test("binary attachments are only sent to providers that receive their contents", () => {
  const files = [{ mimeType: "application/pdf", data: "pdf-data" }];

  assert.equal(hasBinaryAiAttachments(files), true);
  assert.deepEqual(getProvidersSupportingBinaryAttachments(providers, files), [providers[2]]);
});

test("binary attachments have no supported candidates without Gemini", () => {
  const files = [{ mimeType: "image/png", data: "image-data" }];

  assert.deepEqual(getProvidersSupportingBinaryAttachments(providers.slice(0, 2), files), []);
});

test("an attachment with missing binary content is not treated as an empty generic ask", () => {
  const files = [{ mimeType: "application/pdf", data: "" }];

  assert.equal(hasBinaryAiAttachments(files), true);
  assert.equal(hasMalformedBinaryAiAttachments(files), true);
});
