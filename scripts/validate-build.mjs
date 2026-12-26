import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build as buildServer } from "esbuild";
import { build as buildClient } from "vite";

const rootDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = mkdtempSync(join(tmpdir(), "lawfirm-build-validation-"));

try {
  await buildClient({
    configFile: resolve(rootDirectory, "vite.config.ts"),
    root: rootDirectory,
    build: {
      outDir: join(outputDirectory, "client"),
      emptyOutDir: true,
    },
  });
  await buildServer({
    absWorkingDir: rootDirectory,
    entryPoints: [resolve(rootDirectory, "server.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    packages: "external",
    sourcemap: true,
    outfile: join(outputDirectory, "server.cjs"),
  });
} finally {
  rmSync(outputDirectory, { recursive: true, force: true });
}
