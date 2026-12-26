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

test("native platform versions match the frontend release version", () => {
  const appVersion = packageJson.version;
  const tauriConfig = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  const androidBuild = readFileSync(new URL("../android/app/build.gradle", import.meta.url), "utf8");
  const iosProject = readFileSync(new URL("../ios/App/App.xcodeproj/project.pbxproj", import.meta.url), "utf8");

  assert.equal(tauriConfig.version, appVersion);
  assert.match(androidBuild, new RegExp(`versionName\\s+"${appVersion.replaceAll(".", "\\.")}"`));
  assert.match(iosProject, new RegExp(`MARKETING_VERSION = ${appVersion.replaceAll(".", "\\.")};`));
});

test("macOS packages rebuild and bundle the shared Vite frontend", () => {
  const tauriConfig = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  const nativeRuntimeScript = readFileSync(new URL("../scripts/copy-native-runtime.mjs", import.meta.url), "utf8");

  assert.equal(tauriConfig.build.beforeBuildCommand, "npm run build:native");
  assert.equal(tauriConfig.build.frontendDist, "../dist");
  assert.match(packageJson.scripts["build:native"], /vite build --mode native/);
  assert.match(nativeRuntimeScript, /copyFileSync\(\s*path\.resolve\("package\.json"\),\s*path\.resolve\("\.desktop-runtime\/bundle\/package\.json"\)/);
  assert.equal(tauriConfig.app.windows[0].width, 1360);
  assert.equal(tauriConfig.app.windows[0].height, 860);
  assert.doesNotMatch(
    readFileSync(new URL("./index.css", import.meta.url), "utf8"),
    /font-size:\s*(?:17|18)px/,
  );
});

test("client portal statistic cards retain visible backgrounds in older macOS WebKit", () => {
  const styles = readFileSync(new URL("./index.css", import.meta.url), "utf8");
  const clientManagement = readFileSync(new URL("./components/ClientManagement.tsx", import.meta.url), "utf8");

  assert.match(styles, /\.client-management-stat-card--clients\s*\{[^}]*linear-gradient\(to right,/s);
  assert.match(styles, /\.client-management-stat-card--active\s*\{[^}]*linear-gradient\(to right,/s);
  assert.match(styles, /\.client-management-stat-card--online\s*\{[^}]*linear-gradient\(to right,/s);
  assert.equal((clientManagement.match(/client-management-stat-card client-management-stat-card--/g) || []).length, 3);
});
