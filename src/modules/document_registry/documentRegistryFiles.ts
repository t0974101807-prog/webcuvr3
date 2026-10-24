import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { inflateRawSync } from "node:zlib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

const execFileAsync = promisify(execFile);
const MAX_DOCX_BYTES = 15 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 1000;

export class DocumentRegistryFileError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

function readZipEntries(buffer: Buffer): ZipEntry[] {
  const minOffset = Math.max(0, buffer.length - 65_557);
  let endOffset = -1;
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) throw new DocumentRegistryFileError("Tệp tải lên không phải gói DOCX hợp lệ.");

  const entryCount = buffer.readUInt16LE(endOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(endOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  if (entryCount < 1 || entryCount > MAX_ZIP_ENTRIES
    || centralDirectoryOffset + centralDirectorySize > endOffset) {
    throw new DocumentRegistryFileError("Cấu trúc DOCX không hợp lệ hoặc vượt giới hạn.");
  }

  const entries: ZipEntry[] = [];
  const names = new Set<string>();
  let offset = centralDirectoryOffset;
  let totalUncompressed = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new DocumentRegistryFileError("Cấu trúc DOCX không hợp lệ.");
    }
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const externalAttributes = buffer.readUInt32LE(offset + 38);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const entryEnd = offset + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > buffer.length || (method !== 0 && method !== 8)
      || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff
      || localHeaderOffset >= centralDirectoryOffset) {
      throw new DocumentRegistryFileError("DOCX chứa cấu trúc nén không được hỗ trợ.");
    }
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    const pathParts = name.replace(/\\/g, "/").split("/");
    const unixMode = externalAttributes >>> 16;
    if (!name || name.includes("\0") || name.startsWith("/")
      || pathParts.includes("..") || (unixMode & 0xf000) === 0xa000
      || (flags & 1) !== 0 || names.has(name)) {
      throw new DocumentRegistryFileError("DOCX chứa mục không an toàn hoặc bị trùng.");
    }
    totalUncompressed += uncompressedSize;
    if (uncompressedSize > MAX_UNCOMPRESSED_BYTES || totalUncompressed > MAX_UNCOMPRESSED_BYTES
      || (compressedSize === 0 && uncompressedSize > 0)
      || (compressedSize > 0 && uncompressedSize / compressedSize > 200)) {
      throw new DocumentRegistryFileError("DOCX vượt quá giới hạn giải nén an toàn.");
    }
    names.add(name);
    entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset });
    offset = entryEnd;
  }
  if (!names.has("[Content_Types].xml") || !names.has("word/document.xml")) {
    throw new DocumentRegistryFileError("Tệp không có cấu trúc tài liệu Word DOCX.");
  }
  return entries;
}

function readZipEntry(buffer: Buffer, entry: ZipEntry): Buffer {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== 0x04034b50) {
    throw new DocumentRegistryFileError("DOCX không hợp lệ.");
  }
  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const dataOffset = offset + 30 + nameLength + extraLength;
  const dataEnd = dataOffset + entry.compressedSize;
  if (dataEnd > buffer.length) throw new DocumentRegistryFileError("DOCX không hợp lệ.");
  const compressed = buffer.subarray(dataOffset, dataEnd);
  if (entry.method === 0) return compressed;
  try {
    return inflateRawSync(compressed, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
  } catch {
    throw new DocumentRegistryFileError("DOCX không thể được giải nén an toàn.");
  }
}

export function validateDocxUpload(
  filename: string,
  mimetype: string,
  buffer: Buffer,
): { filename: string; sha256: string } {
  const normalizedName = String(filename || "").split(/[\\/]/).pop()?.trim() || "";
  if (!normalizedName.toLowerCase().endsWith(".docx")
    || mimetype !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    throw new DocumentRegistryFileError("Chỉ chấp nhận tệp Microsoft Word .docx.");
  }
  if (!buffer.length || buffer.length > MAX_DOCX_BYTES
    || buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new DocumentRegistryFileError("DOCX rỗng, không hợp lệ hoặc vượt giới hạn 15 MB.");
  }
  const entries = readZipEntries(buffer);
  for (const entry of entries.filter(item => item.name.endsWith(".rels"))) {
    const relationshipXml = readZipEntry(buffer, entry).toString("utf8");
    if (/\bTargetMode\s*=\s*["']External["']/i.test(relationshipXml)) {
      throw new DocumentRegistryFileError("DOCX có liên kết ngoài; hãy tải lên bản đã loại bỏ liên kết ngoài.");
    }
  }
  return {
    filename: normalizedName.slice(0, 255),
    sha256: createHash("sha256").update(buffer).digest("hex"),
  };
}

export async function convertDocxToVerifiedPdf(
  docxBytes: Buffer,
  verificationUrl: string,
): Promise<Buffer> {
  const workDir = await mkdtemp(path.join(tmpdir(), "document-registry-"));
  const inputPath = path.join(workDir, "source.docx");
  const profilePath = path.join(workDir, "libreoffice-profile");
  const outputPath = path.join(workDir, "source.pdf");
  try {
    await writeFile(inputPath, docxBytes, { flag: "wx", mode: 0o600 });
    try {
      await execFileAsync(process.env.LIBREOFFICE_PATH || "soffice", [
        "--headless",
        "--nologo",
        "--nodefault",
        "--nolockcheck",
        "--norestore",
        `-env:UserInstallation=file://${profilePath}`,
        "--convert-to",
        "pdf",
        "--outdir",
        workDir,
        inputPath,
      ], { timeout: 45_000, maxBuffer: 1024 * 1024 });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
        throw new DocumentRegistryFileError(
          "Không thể chuyển Word sang PDF. Cần cài LibreOffice trên máy chủ hoặc cấu hình LIBREOFFICE_PATH.",
          503,
        );
      }
      if (error && typeof error === "object" && "code" in error && error.code === "ETIMEDOUT") {
        throw new DocumentRegistryFileError("LibreOffice chuyển đổi quá thời hạn 45 giây.", 504);
      }
      throw new DocumentRegistryFileError("LibreOffice không thể chuyển đổi tệp DOCX này.", 422);
    }
    const pdf = await PDFDocument.load(await readFile(outputPath));
    const qrImage = await QRCode.toBuffer(verificationUrl, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 360,
    });
    const qr = await pdf.embedPng(qrImage);
    const page = pdf.addPage([595.28, 841.89]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const qrSize = 220;
    page.drawText("INTERNAL DOCUMENT VERIFICATION", {
      x: 120,
      y: 690,
      size: 16,
      font,
      color: rgb(0.12, 0.2, 0.3),
    });
    page.drawImage(qr, {
      x: (page.getWidth() - qrSize) / 2,
      y: 390,
      width: qrSize,
      height: qrSize,
    });
    page.drawText("Sign in to the ERP system to verify this document.", {
      x: 120,
      y: 350,
      size: 11,
      font,
      color: rgb(0.25, 0.3, 0.35),
    });
    return Buffer.from(await pdf.save());
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
