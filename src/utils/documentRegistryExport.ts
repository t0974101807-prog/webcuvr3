import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import type { BrandIdentity } from "./brandIdentity";

export type DocumentRegistryExportRecord = {
  registrationNumber: string | null;
  numberingYear: number | null;
  typeName: string;
  documentDate: string;
  registeredAt: string | null;
  title: string;
  caseId: string | null;
  customerName: string;
  branch: string;
  drafterName?: string;
  responsibleName?: string;
  signerName: string;
  status: string;
  notes: string;
  content?: string;
  fontSize?: number;
  pageSize?: "A4" | "LETTER";
  pageOrientation?: "portrait" | "landscape";
  pageMarginMm?: number;
};

export type DocumentRegistryLayout = {
  fontSize: number;
  pageSize: "A4" | "LETTER";
  pageOrientation: "portrait" | "landscape";
  pageMarginMm: number;
};

export const DEFAULT_DOCUMENT_REGISTRY_LAYOUT: DocumentRegistryLayout = {
  fontSize: 12,
  pageSize: "A4",
  pageOrientation: "portrait",
  pageMarginMm: 25,
};

const statusLabels: Record<string, string> = {
  DRAFT: "Bản nháp",
  REGISTERED: "Đã đăng ký",
  ISSUED: "Đã phát hành",
  CANCELLED: "Đã hủy",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }).format(date);
}

function recordFields(record: DocumentRegistryExportRecord): Array<[string, string]> {
  return [
    ["Số văn bản", record.registrationNumber || "Chưa cấp số"],
    ["Loại văn bản", record.typeName],
    ["Ngày văn bản", formatDate(record.documentDate)],
    ["Ngày đăng ký", formatDate(record.registeredAt)],
    ["Trích yếu", record.title],
    ["Mã hồ sơ", record.caseId || "Văn bản độc lập"],
    ["Khách hàng / bên liên quan", record.customerName || "—"],
    ["Chi nhánh / phòng ban", record.branch || "—"],
    ["Người soạn thảo", record.drafterName || "—"],
    ["Người phụ trách", record.responsibleName || "—"],
    ["Người ký", record.signerName || "—"],
    ["Trạng thái", statusLabels[record.status] || record.status],
    ["Ghi chú nội bộ", record.notes || "—"],
  ];
}

function brandColor(brand: BrandIdentity) {
  return brand.primaryColor.replace(/^#/, "").toUpperCase();
}

function fieldParagraph(label: string, value: string, color: string) {
  return new Paragraph({
    spacing: { after: 120 },
    children: [
      new TextRun({ text: `${label}: `, bold: true, color }),
      new TextRun(value || "—"),
    ],
  });
}

function metadataTable(rows: Array<[string, string]>, color: string) {
  const header = new TableRow({
    tableHeader: true,
    children: ["Thông tin", "Nội dung"].map(label => new TableCell({
      shading: { fill: color },
      children: [new Paragraph({
        children: [new TextRun({ text: label, bold: true, color: "FFFFFF" })],
      })],
    })),
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      header,
      ...rows.map(([label, value]) => new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })] }),
          new TableCell({ children: [new Paragraph(value || "—")] }),
        ],
      })),
    ],
  });
}

export function createDocumentRegistryWordDocument(
  record: DocumentRegistryExportRecord,
  brand: BrandIdentity,
  exportedAt: string,
  exportedBy: string,
) {
  const color = brandColor(brand);
  return new Document({
    creator: exportedBy,
    title: `Sổ đăng ký văn bản · ${record.registrationNumber || record.title}`,
    description: "Trích xuất thông tin đăng ký; không phải toàn văn văn bản pháp lý.",
    styles: {
      default: {
        document: {
          run: { font: brand.bodyFont, size: 22, color: brand.darkColor.slice(1) },
          paragraph: { spacing: { after: 100 } },
        },
        title: {
          run: { font: brand.headingFont, bold: true, size: 30, color },
          paragraph: { spacing: { before: 240, after: 180 } },
        },
        heading1: {
          run: { font: brand.headingFont, bold: true, size: 26, color },
          paragraph: { spacing: { before: 280, after: 120 } },
        },
      },
    },
    sections: [{
      properties: { page: { margin: { top: 1000, right: 1000, bottom: 1000, left: 1000 } } },
      children: [
        new Paragraph({
          text: brand.companyName,
          heading: HeadingLevel.HEADING_1,
          alignment: AlignmentType.CENTER,
        }),
        new Paragraph({
          text: "TRÍCH LỤC SỔ ĐĂNG KÝ VĂN BẢN",
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
        }),
        new Paragraph({
          text: "Bản trích lục chỉ gồm thông tin đăng ký, không thay thế toàn văn văn bản pháp lý.",
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          run: { italics: true, color: brand.darkColor.slice(1) },
        }),
        fieldParagraph("Thời điểm xuất", formatDateTime(exportedAt), color),
        fieldParagraph("Người xuất", exportedBy, color),
        metadataTable(recordFields(record), color),
      ],
    }],
  });
}

function appendText(parent: HTMLElement, tag: string, text: string, style: Partial<CSSStyleDeclaration> = {}) {
  const element = document.createElement(tag);
  element.textContent = text;
  Object.assign(element.style, style);
  parent.appendChild(element);
  return element;
}

function createPdfPage(brand: BrandIdentity, title: string, exportedAt: string, exportedBy: string) {
  const page = document.createElement("section");
  Object.assign(page.style, {
    boxSizing: "border-box",
    width: "800px",
    padding: "48px 56px",
    background: "#ffffff",
    color: brand.darkColor,
    fontFamily: `${brand.bodyFont}, Arial, sans-serif`,
    fontSize: "18px",
    lineHeight: "1.5",
  });
  appendText(page, "div", brand.companyName, {
    color: brand.primaryColor,
    fontFamily: `${brand.headingFont}, Georgia, serif`,
    fontSize: "24px",
    fontWeight: "700",
    textAlign: "center",
  });
  appendText(page, "h1", title, {
    borderBottom: `4px solid ${brand.primaryColor}`,
    color: brand.primaryColor,
    fontFamily: `${brand.headingFont}, Georgia, serif`,
    fontSize: "26px",
    margin: "22px 0 12px",
    paddingBottom: "12px",
    textAlign: "center",
  });
  appendText(page, "p", `Xuất lúc ${formatDateTime(exportedAt)} · Người xuất: ${exportedBy}`, {
    color: "#52606d",
    fontSize: "14px",
    margin: "0 0 18px",
    textAlign: "center",
  });
  return page;
}

async function createPdfBlob(pages: HTMLElement[]) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pageWidth = 186;
  const pageHeight = 273;
  for (const [index, page] of pages.entries()) {
    document.body.appendChild(page);
    try {
      const canvas = await html2canvas(page, { backgroundColor: "#ffffff", scale: 2 });
      const imageHeight = canvas.height * pageWidth / canvas.width;
      if (index > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 12, 12, pageWidth, Math.min(imageHeight, pageHeight));
    } finally {
      page.remove();
    }
  }
  return pdf.output("blob");
}

export async function createDocumentRegistryPdf(
  record: DocumentRegistryExportRecord,
  brand: BrandIdentity,
  exportedAt: string,
  exportedBy: string,
) {
  const page = createPdfPage(brand, "TRÍCH LỤC SỔ ĐĂNG KÝ VĂN BẢN", exportedAt, exportedBy);
  const table = document.createElement("table");
  Object.assign(table.style, { borderCollapse: "collapse", width: "100%", fontSize: "15px" });
  for (const [label, value] of recordFields(record)) {
    const row = table.insertRow();
    for (const text of [label, value]) {
      const cell = row.insertCell();
      cell.textContent = text;
      Object.assign(cell.style, {
        border: "1px solid #d8dee5",
        padding: "8px 10px",
        verticalAlign: "top",
        fontWeight: text === label ? "600" : "400",
        width: text === label ? "32%" : "68%",
      });
    }
  }
  page.appendChild(table);
  appendText(page, "p", "Trích xuất metadata, không phải toàn văn văn bản pháp lý.", {
    color: "#52606d",
    fontSize: "13px",
    marginTop: "18px",
  });
  return createPdfBlob([page]);
}

export async function createDocumentRegistryListPdf(
  records: DocumentRegistryExportRecord[],
  brand: BrandIdentity,
  exportedAt: string,
  exportedBy: string,
) {
  const pages: HTMLElement[] = [];
  for (let offset = 0; offset < records.length; offset += 12) {
    const page = createPdfPage(brand, "SỔ ĐĂNG KÝ VĂN BẢN", exportedAt, exportedBy);
    const table = document.createElement("table");
    Object.assign(table.style, { borderCollapse: "collapse", width: "100%", fontSize: "12px" });
    const header = table.insertRow();
    for (const label of ["Số văn bản", "Ngày", "Loại", "Trích yếu", "Trạng thái"]) {
      const cell = header.insertCell();
      cell.textContent = label;
      Object.assign(cell.style, {
        background: brand.primaryColor,
        border: "1px solid #d8dee5",
        color: "#ffffff",
        fontWeight: "700",
        padding: "7px",
      });
    }
    for (const record of records.slice(offset, offset + 12)) {
      const row = table.insertRow();
      const values = [
        record.registrationNumber || "Bản nháp",
        formatDate(record.documentDate),
        record.typeName,
        record.title,
        statusLabels[record.status] || record.status,
      ];
      for (const value of values) {
        const cell = row.insertCell();
        cell.textContent = value;
        Object.assign(cell.style, { border: "1px solid #d8dee5", padding: "7px", verticalAlign: "top" });
      }
    }
    page.appendChild(table);
    pages.push(page);
  }
  if (!pages.length) pages.push(createPdfPage(brand, "SỔ ĐĂNG KÝ VĂN BẢN", exportedAt, exportedBy));
  return createPdfBlob(pages);
}

export async function createDocumentRegistryWordBlob(
  record: DocumentRegistryExportRecord,
  brand: BrandIdentity,
  exportedAt: string,
  exportedBy: string,
) {
  return Packer.toBlob(createDocumentRegistryWordDocument(record, brand, exportedAt, exportedBy));
}

function documentLayout(record: DocumentRegistryExportRecord): DocumentRegistryLayout {
  return {
    fontSize: record.fontSize ?? DEFAULT_DOCUMENT_REGISTRY_LAYOUT.fontSize,
    pageSize: record.pageSize ?? DEFAULT_DOCUMENT_REGISTRY_LAYOUT.pageSize,
    pageOrientation: record.pageOrientation ?? DEFAULT_DOCUMENT_REGISTRY_LAYOUT.pageOrientation,
    pageMarginMm: record.pageMarginMm ?? DEFAULT_DOCUMENT_REGISTRY_LAYOUT.pageMarginMm,
  };
}

function pageDimensions(layout: DocumentRegistryLayout) {
  const dimensions = layout.pageSize === "A4"
    ? { width: 210, height: 297 }
    : { width: 216, height: 279 };
  return layout.pageOrientation === "portrait"
    ? dimensions
    : { width: dimensions.height, height: dimensions.width };
}

export async function createDocumentRegistryOfficialWordBlob(
  record: DocumentRegistryExportRecord,
  brand: BrandIdentity,
) {
  const layout = documentLayout(record);
  const dimensions = layout.pageSize === "A4"
    ? { width: 210, height: 297 }
    : { width: 216, height: 279 };
  const mmToTwips = (millimeters: number) => Math.round(millimeters * 56.6929);
  const color = brandColor(brand);
  const paragraphs = (record.content || "").split(/\r?\n/).map(text => new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun({ text, font: brand.bodyFont, size: layout.fontSize * 2, color: brand.darkColor.slice(1) })],
  }));
  const document = new Document({
    creator: record.drafterName || brand.companyName,
    title: record.title,
    description: `Văn bản ${record.registrationNumber || "chưa cấp số"}`,
    styles: {
      default: {
        document: {
          run: { font: brand.bodyFont, size: layout.fontSize * 2, color: brand.darkColor.slice(1) },
          paragraph: { spacing: { after: 120 } },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          size: {
            width: mmToTwips(dimensions.width),
            height: mmToTwips(dimensions.height),
            orientation: layout.pageOrientation,
          },
          margin: {
            top: mmToTwips(layout.pageMarginMm),
            right: mmToTwips(layout.pageMarginMm),
            bottom: mmToTwips(layout.pageMarginMm),
            left: mmToTwips(layout.pageMarginMm),
          },
        },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [new TextRun({ text: brand.companyName, bold: true, font: brand.headingFont, color, size: (layout.fontSize + 2) * 2 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [new TextRun({ text: record.typeName.toLocaleUpperCase("vi-VN"), bold: true, font: brand.headingFont })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: record.registrationNumber || "Chưa cấp số", italics: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          heading: HeadingLevel.TITLE,
          spacing: { after: 160 },
          children: [new TextRun({ text: record.title, bold: true, font: brand.headingFont, color })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 280 },
          children: [new TextRun({ text: formatDate(record.documentDate) })],
        }),
        ...paragraphs,
        ...(record.signerName ? [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 360, after: 120 },
            children: [new TextRun({ text: "NGƯỜI KÝ", bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 720 },
            children: [new TextRun({ text: record.signerName })],
          }),
        ] : []),
      ],
    }],
  });
  return Packer.toBlob(document);
}

export async function createDocumentRegistryOfficialPdfBlob(
  record: DocumentRegistryExportRecord,
  brand: BrandIdentity,
) {
  const layout = documentLayout(record);
  const dimensions = pageDimensions(layout);
  const page = document.createElement("article");
  Object.assign(page.style, {
    boxSizing: "border-box",
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${dimensions.width}mm`,
    minHeight: `${dimensions.height}mm`,
    padding: `${layout.pageMarginMm}mm`,
    background: "#ffffff",
    color: brand.darkColor,
    fontFamily: `${brand.bodyFont}, Georgia, serif`,
    fontSize: `${layout.fontSize}pt`,
    lineHeight: "1.5",
    whiteSpace: "pre-wrap",
  });
  appendText(page, "header", brand.companyName, {
    color: brand.primaryColor,
    fontFamily: `${brand.headingFont}, Georgia, serif`,
    fontSize: `${layout.fontSize + 2}pt`,
    fontWeight: "700",
    textAlign: "center",
  });
  appendText(page, "p", record.typeName.toLocaleUpperCase("vi-VN"), {
    fontWeight: "700",
    margin: "8pt 0 4pt",
    textAlign: "center",
  });
  appendText(page, "p", record.registrationNumber || "Chưa cấp số", {
    margin: "0 0 20pt",
    textAlign: "center",
  });
  appendText(page, "h1", record.title, {
    color: brand.primaryColor,
    fontFamily: `${brand.headingFont}, Georgia, serif`,
    fontSize: `${layout.fontSize + 4}pt`,
    margin: "0 0 10pt",
    textAlign: "center",
  });
  appendText(page, "p", formatDate(record.documentDate), { margin: "0 0 24pt", textAlign: "center" });
  appendText(page, "div", record.content || "", { whiteSpace: "pre-wrap", overflowWrap: "anywhere" });
  if (record.signerName) {
    appendText(page, "p", "NGƯỜI KÝ", { fontWeight: "700", margin: "28pt 0 0", textAlign: "right" });
    appendText(page, "p", record.signerName, { margin: "44pt 0 0", textAlign: "right" });
  }
  appendText(page, "footer", brand.legalName || brand.companyName, {
    borderTop: `1px solid ${brand.accentColor}`,
    fontSize: "9pt",
    marginTop: "32pt",
    paddingTop: "8pt",
    textAlign: "center",
  });
  document.body.appendChild(page);
  try {
    const canvas = await html2canvas(page, { backgroundColor: "#ffffff", scale: 2 });
    const pdf = new jsPDF({
      orientation: layout.pageOrientation,
      unit: "mm",
      format: layout.pageSize.toLowerCase(),
      compress: true,
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const pixelsPerMm = canvas.width / pageWidth;
    const sliceHeight = Math.max(1, Math.floor(pageHeight * pixelsPerMm));
    const pageCount = Math.max(1, Math.ceil(canvas.height / sliceHeight));
    for (let index = 0; index < pageCount; index += 1) {
      const sourceY = index * sliceHeight;
      const currentHeight = Math.min(sliceHeight, canvas.height - sourceY);
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = currentHeight;
      const context = pageCanvas.getContext("2d");
      if (!context) throw new Error("Không thể dựng nội dung PDF.");
      context.drawImage(canvas, 0, sourceY, canvas.width, currentHeight, 0, 0, canvas.width, currentHeight);
      if (index > 0) pdf.addPage();
      const renderedHeight = Math.min(pageHeight, currentHeight / pixelsPerMm);
      pdf.addImage(pageCanvas.toDataURL("image/png"), "PNG", 0, 0, pageWidth, renderedHeight);
    }
    return pdf.output("blob");
  } finally {
    page.remove();
  }
}
