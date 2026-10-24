import fs from "fs";
import path from "path";
// @ts-ignore
import * as pdfParseModule from "pdf-parse";
const pdfParse = (pdfParseModule as any).default || pdfParseModule;
import * as XLSX from "@e965/xlsx";
import { extractDocxText } from "./docxText";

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

export function saveFileToNAS(file: any, caseId: string) {
  const folder = path.join(NAS_STORAGE_PATH, caseId);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  const filename = `${Date.now()}_${file.originalname}`;
  const full = path.join(folder, filename);
  fs.writeFileSync(full, file.buffer);
  return { filename, path: full };
}

export async function extractTextFromFile(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === ".pdf") {
      const data = await pdfParse(fs.readFileSync(filePath));
      return data.text;
    }
    if (ext === ".docx") {
      return await extractDocxText(fs.readFileSync(filePath));
    }
    if (ext === ".xlsx") {
      const wb = XLSX.readFile(filePath);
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
