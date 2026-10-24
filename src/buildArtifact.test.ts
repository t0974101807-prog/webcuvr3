import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");

test("production build emits the server bundle into the Docker runtime directory", () => {
  assert.match(packageJson.scripts.build, /--outfile=dist\/server\.cjs\b/);
  assert.equal(packageJson.scripts.start, "node dist/server.cjs");
  assert.match(dockerfile, /COPY --from=build --chown=10001:10001 \/app\/dist \.\/dist/);
  assert.match(dockerfile, /CMD \["node", "dist\/server\.cjs"\]/);
});

test("Windows installer metadata is ASCII without changing the in-app Vietnamese title", () => {
  const windowsConfig = JSON.parse(readFileSync(new URL("../src-tauri/tauri.windows.conf.json", import.meta.url), "utf8"));
  const applicationTitle = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"))
    .app.windows[0].title;

  assert.equal(windowsConfig.productName, "Anh Duong Law");
  assert.match(windowsConfig.productName, /^[\x00-\x7F]+$/);
  assert.equal(applicationTitle, "Ánh Dương Law");
});
