import assert from "node:assert/strict";
import { test } from "node:test";
import { askAI } from "./ai.service";

function installMockLocalStorage() {
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
  return () => {
    if (previousDescriptor) {
      Object.defineProperty(globalThis, "localStorage", previousDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  };
}

test("askAI preserves its text return while exposing case scope and actual provider attribution", async () => {
  const originalFetch = globalThis.fetch;
  const restoreLocalStorage = installMockLocalStorage();
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ text: "Case analysis", providerUsed: "Configured Gemini" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const providersUsed: string[] = [];
    const response = await askAI("Analyze this case", [], false, {
      caseId: "case-42",
      onProviderUsed: provider => providersUsed.push(provider),
    });

    assert.equal(response, "Case analysis");
    assert.equal(requestBody?.caseId, "case-42");
    assert.deepEqual(providersUsed, ["Configured Gemini"]);
  } finally {
    globalThis.fetch = originalFetch;
    restoreLocalStorage();
  }
});

test("askAI remains compatible with older responses that omit provider attribution", async () => {
  const originalFetch = globalThis.fetch;
  const restoreLocalStorage = installMockLocalStorage();
  globalThis.fetch = async () => new Response(JSON.stringify({ text: "Generic answer" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

  try {
    const providersUsed: string[] = [];
    const response = await askAI("A generic question", [], false, {
      onProviderUsed: provider => providersUsed.push(provider),
    });

    assert.equal(response, "Generic answer");
    assert.deepEqual(providersUsed, []);
  } finally {
    globalThis.fetch = originalFetch;
    restoreLocalStorage();
  }
});

test("askAI continues placing text-extracted attachments in the prompt", async () => {
  const originalFetch = globalThis.fetch;
  const restoreLocalStorage = installMockLocalStorage();
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ text: "Summary" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const response = await askAI("Summarize", [
      { text: "Extracted DOCX text", name: "contract.docx" },
    ]);

    assert.equal(response, "Summary");
    assert.match(String(requestBody?.prompt), /Extracted DOCX text/);
    assert.deepEqual(requestBody?.files, []);
    assert.equal("caseId" in (requestBody || {}), false);
  } finally {
    globalThis.fetch = originalFetch;
    restoreLocalStorage();
  }
});

test("askAI rejects binary attachments without content instead of sending an ungrounded request", async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const restoreLocalStorage = installMockLocalStorage();
  let requestCount = 0;
  globalThis.fetch = async () => {
    requestCount += 1;
    return new Response(JSON.stringify({ text: "Should not be requested" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  console.error = () => {};

  try {
    await assert.rejects(
      askAI("Summarize the attached PDF", [
        { mimeType: "application/pdf", data: "", name: "empty.pdf" },
      ]),
      /không có nội dung để phân tích/,
    );
    assert.equal(requestCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
    restoreLocalStorage();
  }
});
