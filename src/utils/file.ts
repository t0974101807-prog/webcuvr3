import fs from "fs";
import path from "path";
import { randomUUID } from "node:crypto";
// @ts-ignore
import * as pdfParseModule from "pdf-parse";
const pdfParse = (pdfParseModule as any).default || pdfParseModule;
import * as XLSX from "@e965/xlsx";
import { extractDocxText } from "./docxText";
import { getCloudflareR2Key, getCloudflareR2Store, toCloudflareR2Uri } from "../services/cloudflareR2";

export const NAS_STORAGE_PATH = path.resolve(process.env.NAS_STORAGE_DIR || (process.env.NODE_ENV === "production"
  ? path.join(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"), "nas_storage")
  : path.join(process.cwd(), "nas_storage")));
if (!fs.existsSync(NAS_STORAGE_PATH)) fs.mkdirSync(NAS_STORAGE_PATH, { recursive: true });

function isPathWithin(rootPath: string, targetPath: string): boolean {
  const relativePath = path.relative(path.resolve(rootPath), path.resolve(targetPath));
  return relativePath === "" || (
    relativePath !== ".."
    && !relativePath.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relativePath)
  );
}

export function isPublicUploadPath(uploadRoot: string, privateRoot: string, requestPath: string): boolean {
  const resolvedUploadRoot = path.resolve(uploadRoot);
  const resolvedPrivateRoot = path.resolve(privateRoot);
  const requestedPath = path.resolve(resolvedUploadRoot, `.${requestPath}`);
  if (isPathWithin(resolvedPrivateRoot, requestedPath)) return false;

  try {
    const realRequestedPath = fs.realpathSync(requestedPath);
    const realPrivateRoot = fs.existsSync(resolvedPrivateRoot)
      ? fs.realpathSync(resolvedPrivateRoot)
      : resolvedPrivateRoot;
    return !isPathWithin(realPrivateRoot, realRequestedPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return true;
    throw error;
  }
}

export async function saveFileToNAS(file: any, caseId: string) {
  const safeCaseId = encodeURIComponent(String(caseId));
  const safeOriginalName = path.basename(String(file.originalname || "upload.bin"));
  const filename = `${Date.now()}_${safeOriginalName}`;
  const r2Store = getCloudflareR2Store();
  if (r2Store) {
    const key = `case-files/${safeCaseId}/${randomUUID()}_${safeOriginalName}`;
    await r2Store.put(key, file.buffer, file.mimetype || "application/octet-stream");
    return { filename, path: toCloudflareR2Uri(key) };
  }

  const folder = path.join(NAS_STORAGE_PATH, safeCaseId);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  const full = path.join(folder, filename);
  fs.writeFileSync(full, file.buffer);
  return { filename, path: full };
}

export async function readStoredFileBuffer(filePath: string): Promise<Buffer> {
  const r2Key = getCloudflareR2Key(filePath);
  if (r2Key) {
    const r2Store = getCloudflareR2Store();
    if (!r2Store) throw new Error("Cloudflare R2 is required to read this stored file.");
    return r2Store.get(r2Key);
  }
  return fs.promises.readFile(filePath);
}

export async function deleteStoredFile(filePath?: string): Promise<void> {
  if (!filePath) return;
  const r2Key = getCloudflareR2Key(filePath);
  if (r2Key) {
    const r2Store = getCloudflareR2Store();
    if (!r2Store) throw new Error("Cloudflare R2 is required to delete this stored file.");
    await r2Store.delete(r2Key);
    return;
  }

  const projectUploadRoot = path.resolve(process.cwd(), "uploads");
  const configuredUploadRoot = path.resolve(process.env.UPLOAD_DIR || projectUploadRoot);
  if (!fs.existsSync(filePath)) return;
  const resolveStoragePath = (value: string) => {
    const absolutePath = path.resolve(value);
    try {
      return fs.realpathSync(absolutePath);
    } catch {
      return absolutePath;
    }
  };
  const absolutePath = resolveStoragePath(filePath);
  const managedRoots = [configuredUploadRoot, projectUploadRoot, NAS_STORAGE_PATH].map(resolveStoragePath);
  if (!managedRoots.some((root) => isPathWithin(root, absolutePath))) return;
  await fs.promises.unlink(filePath);
}

export async function extractTextFromFile(filePath: string) {
  const ext = path.extname(getCloudflareR2Key(filePath) || filePath).toLowerCase();
  try {
    const fileBuffer = await readStoredFileBuffer(filePath);
    if (ext === ".pdf") {
      const data = await pdfParse(fileBuffer);
      return data.text;
    }
    if (ext === ".docx") {
      return await extractDocxText(fileBuffer);
    }
    if (ext === ".xlsx") {
      const wb = XLSX.read(fileBuffer);
      let text = "";
      wb.SheetNames.forEach(s => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1 });
        text += JSON.stringify(rows) + "\n";
      });
      return text;
    }
  } catch (e) {
    console.error("Error extracting text:", e);
  }
  return "";
}
