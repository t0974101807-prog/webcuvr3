export interface CmykRasterPage {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

function toBytes(value: string) {
  return new TextEncoder().encode(value);
}

function toCmyk(page: CmykRasterPage) {
  if (!Number.isInteger(page.width) || !Number.isInteger(page.height) || page.width < 1 || page.height < 1) {
    throw new Error("Kích thước ảnh in không hợp lệ.");
  }
  if (page.rgba.length !== page.width * page.height * 4) {
    throw new Error("Dữ liệu ảnh in không đầy đủ.");
  }

  const cmyk = new Uint8Array(page.width * page.height * 4);
  for (let sourceIndex = 0, targetIndex = 0; sourceIndex < page.rgba.length; sourceIndex += 4, targetIndex += 4) {
    const alpha = page.rgba[sourceIndex + 3] / 255;
    const red = (page.rgba[sourceIndex] * alpha + 255 * (1 - alpha)) / 255;
    const green = (page.rgba[sourceIndex + 1] * alpha + 255 * (1 - alpha)) / 255;
    const blue = (page.rgba[sourceIndex + 2] * alpha + 255 * (1 - alpha)) / 255;
    const black = 1 - Math.max(red, green, blue);
    const divisor = 1 - black || 1;

    cmyk[targetIndex] = Math.round(((1 - red - black) / divisor) * 255);
    cmyk[targetIndex + 1] = Math.round(((1 - green - black) / divisor) * 255);
    cmyk[targetIndex + 2] = Math.round(((1 - blue - black) / divisor) * 255);
    cmyk[targetIndex + 3] = Math.round(black * 255);
  }
  return cmyk;
}

export function createCmykPrintPdf(pages: CmykRasterPage[], widthMm: number, heightMm: number) {
  if (!pages.length) throw new Error("Không có mặt thẻ để xuất.");
  const widthPoints = (widthMm * 72) / 25.4;
  const heightPoints = (heightMm * 72) / 25.4;
  const objectCount = 2 + pages.length * 3;
  const chunks: Uint8Array[] = [];
  const objectOffsets = new Array<number>(objectCount + 1).fill(0);
  let byteLength = 0;

  const append = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const appendText = (text: string) => append(toBytes(text));
  const appendObject = (id: number, body: string) => {
    objectOffsets[id] = byteLength;
    appendText(`${id} 0 obj\n${body}\nendobj\n`);
  };
  const appendStreamObject = (id: number, dictionary: string, data: Uint8Array) => {
    objectOffsets[id] = byteLength;
    appendText(`${id} 0 obj\n${dictionary.replace("/Length 0", `/Length ${data.length}`)}\nstream\n`);
    append(data);
    appendText("\nendstream\nendobj\n");
  };

  appendText("%PDF-1.4\n");
  appendObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const pageIds = pages.map((_, index) => 3 + index * 3);
  appendObject(2, `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);

  pages.forEach((page, index) => {
    const pageId = pageIds[index];
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const imageBytes = toCmyk(page);
    const content = toBytes(`q\n${widthPoints} 0 0 ${heightPoints} 0 0 cm\n/Im0 Do\nQ`);

    appendObject(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPoints} ${heightPoints}] /Resources << /ProcSet [/PDF /ImageC] /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    appendStreamObject(imageId, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceCMYK /BitsPerComponent 8 /Length 0 >>`, imageBytes);
    appendStreamObject(contentId, `<< /Length 0 >>`, content);
  });

  const xrefOffset = byteLength;
  appendText(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= objectCount; id += 1) {
    appendText(`${String(objectOffsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  appendText(`trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  const pdfBytes = new Uint8Array(byteLength);
  let writeOffset = 0;
  chunks.forEach(chunk => {
    pdfBytes.set(chunk, writeOffset);
    writeOffset += chunk.length;
  });
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

export function canvasToCmykPrintPdf(canvases: HTMLCanvasElement[], widthMm: number, heightMm: number) {
  const pages = canvases.map(canvas => {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Không thể đọc ảnh để chuyển sang CMYK.");
    return {
      width: canvas.width,
      height: canvas.height,
      rgba: context.getImageData(0, 0, canvas.width, canvas.height).data
    };
  });
  return createCmykPrintPdf(pages, widthMm, heightMm);
}