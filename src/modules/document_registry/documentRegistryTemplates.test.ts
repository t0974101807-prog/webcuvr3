import assert from "node:assert/strict";
import { test } from "node:test";
import { DOCUMENT_REGISTRY_TEMPLATES } from "./documentRegistryTemplates";

test("provides the four requested editable document templates", () => {
  assert.deepEqual(
    DOCUMENT_REGISTRY_TEMPLATES.map(template => template.id),
    ["legal-service-contract", "legal-consultation", "contract-liquidation", "legal-advice-letter"],
  );
  for (const template of DOCUMENT_REGISTRY_TEMPLATES) {
    assert.ok(template.fields.length > 0);
    assert.ok(template.buildContent({}).length > 0);
  }
});

test("inserts user-entered template fields into the previewable document body", () => {
  const template = DOCUMENT_REGISTRY_TEMPLATES.find(item => item.id === "legal-consultation");
  assert.ok(template);
  const content = template.buildContent({ client: "Khách hàng thử", question: "Nội dung cần tư vấn" });

  assert.match(content, /Khách hàng thử/);
  assert.match(content, /Nội dung cần tư vấn/);
});
