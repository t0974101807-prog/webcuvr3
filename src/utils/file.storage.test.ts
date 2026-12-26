import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const tempRoot = mkdtempSync(path.join(os.tmpdir(), "lawfirm-storage-test-"));
process.env.NODE_ENV = "production";
process.env.UPLOAD_DIR = path.join(tempRoot, "uploads");
delete process.env.NAS_STORAGE_DIR;

const { deleteStoredFile, isPublicUploadPath, saveFileToNAS } = await import("./file");

after(() => {
  rmSync(tempRoot, { recursive: true, force: true });
});

test("stores production case files below the configured persistent upload directory", async () => {
  const saved = await saveFileToNAS({ originalname: "fixture.txt", buffer: Buffer.from("persisted") }, "case-1");
  assert.equal(saved.path, path.join(tempRoot, "uploads", "nas_storage", "case-1", saved.filename));
  assert.equal(readFileSync(saved.path, "utf8"), "persisted");
});

test("deletes local files only from configured upload and NAS roots", async () => {
  const uploadFile = path.join(tempRoot, "uploads", "public.txt");
  const nasFile = path.join(tempRoot, "uploads", "nas_storage", "case-1", "private.txt");
  const outsideFile = path.join(tempRoot, "outside.txt");
  mkdirSync(path.dirname(nasFile), { recursive: true });
  writeFileSync(uploadFile, "public");
  writeFileSync(nasFile, "private");
  writeFileSync(outsideFile, "keep");

  await deleteStoredFile(uploadFile);
  await deleteStoredFile(nasFile);
  await deleteStoredFile(outsideFile);

  assert.equal(existsSync(uploadFile), false);
  assert.equal(existsSync(nasFile), false);
  assert.equal(existsSync(outsideFile), true);
});

test("blocks private case storage from the public uploads tree", () => {
  const uploadRoot = path.join(tempRoot, "uploads");
  const privateRoot = path.join(uploadRoot, "nas_storage");

  assert.equal(isPublicUploadPath(uploadRoot, privateRoot, "/nas_storage/case-1/file.pdf"), false);
  assert.equal(isPublicUploadPath(uploadRoot, privateRoot, "/logo.png"), true);
});

test("blocks public upload symlinks that resolve into private case storage", () => {
  const uploadRoot = path.join(tempRoot, "uploads");
  const privateRoot = path.join(uploadRoot, "nas_storage");
  const privateCase = path.join(privateRoot, "case-1");
  mkdirSync(privateCase, { recursive: true });
  writeFileSync(path.join(privateCase, "file.pdf"), "private");
  symlinkSync(privateCase, path.join(uploadRoot, "linked-case"), "dir");

  assert.equal(isPublicUploadPath(uploadRoot, privateRoot, "/linked-case/file.pdf"), false);
});

test("does not expose private case storage configured outside the uploads tree", () => {
  const uploadRoot = path.join(tempRoot, "uploads");
  const privateRoot = path.join(tempRoot, "private-case-files");

  assert.equal(isPublicUploadPath(uploadRoot, privateRoot, "/logo.png"), true);
});
