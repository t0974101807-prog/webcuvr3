import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from "docx";
import type { BrandIdentity } from "./brandIdentity";
import { hexToCmyk, hexToRgb } from "./brandIdentity";
import { BRAND_PRODUCT_CATALOG, BRAND_PRODUCT_CATEGORY_NAMES } from "./brandProducts";

function textParagraph(text: string, options: { bold?: boolean; color?: string; size?: number } = {}) {
  return new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun({
      text,
      bold: options.bold,
      color: options.color?.replace("#", ""),
      size: options.size
    })]
  });
}

function sectionHeading(text: string) {
  return new Paragraph({
    text,
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 120 }
  });
}

function fieldParagraph(label: string, value: string, brand: BrandIdentity) {
  return new Paragraph({
    spacing: { after: 100 },
    children: [
      new TextRun({ text: `${label}: `, bold: true, color: brand.primaryColor.slice(1) }),
      new TextRun(value || "—")
    ]
  });
}

function colorTable(brand: BrandIdentity) {
  const header = new TableRow({
    tableHeader: true,
    children: ["Màu sắc", "HEX", "RGB", "CMYK"].map(label => new TableCell({
      shading: { fill: brand.primaryColor.slice(1) },
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: label, bold: true, color: "FFFFFF" })]
      })]
    }))
  });
  const colors = brand.colorPalette.map(color => {
    const rgb = hexToRgb(color.hex);
    const cmyk = hexToCmyk(color.hex);
    return new TableRow({
      children: [
        new TableCell({
          shading: { fill: color.hex.slice(1) },
          children: [new Paragraph({
            children: [new TextRun({ text: color.name, bold: true, color: ["#FFFFFF", "#F9F9F7"].includes(color.hex.toUpperCase()) ? "000000" : "FFFFFF" })]
          })]
        }),
        new TableCell({ children: [new Paragraph(color.hex)] }),
        new TableCell({ children: [new Paragraph(`${rgb.r}, ${rgb.g}, ${rgb.b}`)] }),
        new TableCell({ children: [new Paragraph(`${cmyk.c}, ${cmyk.m}, ${cmyk.y}, ${cmyk.k}%`)] })
      ]
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [3200, 1800, 2300, 2700],
    rows: [header, ...colors]
  });
}

function productParagraphs(brand: BrandIdentity) {
  const recordsById = new Map(brand.brandProductRecords.map(record => [record.id, record]));
  const categories = Array.from(new Set(BRAND_PRODUCT_CATALOG.map(product => product.categoryId)));
  return categories.flatMap(categoryId => {
    const category = brand.assetCategories.find(item => item.id === categoryId)?.name
      || BRAND_PRODUCT_CATEGORY_NAMES[categoryId]
      || categoryId;
    const products = BRAND_PRODUCT_CATALOG.filter(product => product.categoryId === categoryId);
    return [
      new Paragraph({ text: category, heading: HeadingLevel.HEADING_2, spacing: { before: 220, after: 80 } }),
      ...products.map(product => {
        const record = recordsById.get(product.id);
        const status = record?.archived ? " · Đã lưu trữ" : "";
        return new Paragraph({
          bullet: { level: 0 },
          indent: { left: 360 },
          spacing: { after: 60 },
          children: [
            new TextRun({ text: record?.title || product.name, bold: true }),
            new TextRun({ text: ` · ${product.dimensions}${status}` })
          ]
        });
      })
    ];
  });
}

function logoImageData(url: string) {
  return new Promise<{ data: Uint8Array; width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Không thể chuyển logo sang định dạng ảnh cho Word."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(async blob => {
        if (!blob) {
          reject(new Error("Không thể tạo ảnh logo cho tài liệu Word."));
          return;
        }
        resolve({
          data: new Uint8Array(await blob.arrayBuffer()),
          width: canvas.width,
          height: canvas.height
        });
      }, "image/png");
    };
    image.onerror = () => reject(new Error("Không thể tải logo để xuất tài liệu Word."));
    image.src = url;
  });
}

export function createBrandIdentityWordDocument(
  brand: BrandIdentity,
  logo?: { data: Uint8Array; width: number; height: number }
) {
  const content: (Paragraph | Table)[] = [];
  if (logo) {
    const imageWidth = 180;
    content.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 260 },
      children: [new ImageRun({
        type: "png",
        data: logo.data,
        transformation: {
          width: imageWidth,
          height: imageWidth * logo.height / logo.width
        }
      })]
    }));
  }
  content.push(
    new Paragraph({
      text: "CẨM NANG NHẬN DIỆN THƯƠNG HIỆU",
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      run: { bold: true, color: brand.primaryColor.slice(1), font: brand.headingFont }
    }),
    new Paragraph({
      text: brand.companyName,
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      run: { bold: true, color: brand.primaryColor.slice(1), font: brand.headingFont }
    }),
    new Paragraph({
      text: brand.tagline,
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      run: { italics: true, color: brand.darkColor.slice(1), font: brand.bodyFont }
    }),
    sectionHeading("Thông tin thương hiệu"),
    fieldParagraph("Tên thương hiệu", brand.companyName, brand),
    fieldParagraph("Tên pháp lý", brand.legalName, brand),
    fieldParagraph("Slogan", brand.tagline, brand),
    fieldParagraph("Điện thoại", brand.phone, brand),
    fieldParagraph("Email", brand.email, brand),
    fieldParagraph("Website", brand.website, brand),
    fieldParagraph("Địa chỉ", brand.address, brand),
    sectionHeading("Logo và quy chuẩn sử dụng"),
    fieldParagraph("Logo đang sử dụng", brand.logoUrl || "Chưa cấu hình", brand),
    fieldParagraph("Logo trong thư viện", brand.logoAssets.join(", "), brand),
    fieldParagraph("Logo lưu trữ", brand.archivedLogoAssets.join(", "), brand),
    fieldParagraph("Ý nghĩa và cấu trúc", brand.logoConcept, brand),
    fieldParagraph("Vùng an toàn", brand.logoClearSpace, brand),
    fieldParagraph("Hướng dẫn sử dụng", brand.usageGuidelines, brand),
    sectionHeading("Bảng màu thương hiệu"),
    colorTable(brand),
    sectionHeading("Kiểu chữ"),
    fieldParagraph("Phông tiêu đề", brand.headingFont, brand),
    fieldParagraph("Phông nội dung", brand.bodyFont, brand),
    sectionHeading("Quy cách in ấn"),
    textParagraph(brand.printSpecifications || "Chưa có quy cách in ấn.", { color: brand.darkColor }),
    textParagraph("Giá trị CMYK là phép quy đổi tổng quát từ RGB; cần hiệu chỉnh theo ICC/Pantone của nhà in.", { color: brand.darkColor }),
    sectionHeading("Tài sản thương hiệu bổ sung"),
    ...brand.brandAssets.map(asset => textParagraph(`${asset.name} · ${asset.url} · ${asset.mimeType}`)),
    sectionHeading("Danh mục sản phẩm nhận diện"),
    ...productParagraphs(brand)
  );

  return new Document({
    creator: brand.legalName,
    title: `Cẩm nang nhận diện thương hiệu ${brand.companyName}`,
    description: "Cẩm nang nhận diện thương hiệu Ánh Dương Law",
    styles: {
      default: {
        document: {
          run: { font: brand.bodyFont, size: 22, color: brand.darkColor.slice(1) },
          paragraph: { spacing: { after: 100 } }
        },
        title: {
          run: { font: brand.headingFont, bold: true, size: 30, color: brand.primaryColor.slice(1) },
          paragraph: { spacing: { before: 240, after: 200 } }
        },
        heading1: {
          run: { font: brand.headingFont, bold: true, size: 26, color: brand.primaryColor.slice(1) },
          paragraph: { spacing: { before: 320, after: 120 } }
        },
        heading2: {
          run: { font: brand.headingFont, bold: true, size: 23, color: brand.primaryColor.slice(1) },
          paragraph: { spacing: { before: 220, after: 80 } }
        }
      }
    },
    sections: [{
      properties: { page: { margin: { top: 1000, right: 1000, bottom: 1000, left: 1000 } } },
      children: content
    }]
  });
}

export async function downloadBrandIdentityWordDocument(brand: BrandIdentity) {
  const logo = brand.logoUrl ? await logoImageData(brand.logoUrl) : undefined;
  const file = await Packer.toBlob(createBrandIdentityWordDocument(brand, logo));
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "cam-nang-nhan-dien-thuong-hieu-anh-duong.docx";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
