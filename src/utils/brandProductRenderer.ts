import type { BrandIdentity, BrandProductRecord } from "./brandIdentity";
import type { BrandProductSide, BrandProductTemplate } from "./brandProducts";
import { getBrandProductSize } from "./brandProductSizing";
import { isBrandProductImage } from "./brandProducts";

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Không thể tải ảnh nhận diện: ${url}`));
    image.src = url;
  });
}

function drawContained(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function getCardInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "AD";
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join("").toLocaleUpperCase("vi");
  return `${Array.from(words[0])[0]}${Array.from(words[words.length - 1])[0]}`.toLocaleUpperCase("vi");
}

export function wrapBrandProductText(
  value: string,
  width: number,
  maxLines: number,
  measureText: (value: string) => number
) {
  const lines: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let line = "";
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    for (const word of words) {
      if (line && measureText(`${line} ${word}`) <= width) {
        line = `${line} ${word}`;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of Array.from(word)) {
        if (line && measureText(`${line}${character}`) > width) {
          lines.push(line);
          line = character;
        } else {
          line += character;
        }
      }
    }
    if (line) lines.push(line);
  }

  const truncated = lines.length > maxLines;
  const visibleLines = lines.slice(0, maxLines);
  if (truncated && visibleLines.length) {
    let lastLine = visibleLines[visibleLines.length - 1];
    while (lastLine && measureText(`${lastLine}…`) > width) {
      lastLine = Array.from(lastLine).slice(0, -1).join("");
    }
    visibleLines[visibleLines.length - 1] = `${lastLine}…`;
  }
  return { lines: visibleLines, truncated };
}

export function getBrandProductCanvasDimensions(product: Pick<BrandProductTemplate, "widthMm" | "heightMm" | "pixelWidth" | "pixelHeight">) {
  if (product.pixelWidth && product.pixelHeight) {
    const areaScale = Math.min(1, Math.sqrt(12_000_000 / (product.pixelWidth * product.pixelHeight)));
    return {
      width: Math.max(1, Math.round(product.pixelWidth * areaScale)),
      height: Math.max(1, Math.round(product.pixelHeight * areaScale))
    };
  }
  const dpi = Math.max(product.widthMm, product.heightMm) > 420 ? 100 : 300;
  const pixelsPerMm = dpi / 25.4;
  const scale = Math.min(1, 6000 / (Math.max(product.widthMm, product.heightMm) * pixelsPerMm));
  const dimensions = {
    width: Math.max(1, Math.round(product.widthMm * pixelsPerMm * scale)),
    height: Math.max(1, Math.round(product.heightMm * pixelsPerMm * scale))
  };
  const areaScale = Math.min(1, Math.sqrt(12_000_000 / (dimensions.width * dimensions.height)));
  return {
    width: Math.max(1, Math.round(dimensions.width * areaScale)),
    height: Math.max(1, Math.round(dimensions.height * areaScale))
  };
}

export function getBrandProductTypographyScale(width: number, height: number) {
  return Math.min(width, height);
}

export function getEmployeeCardLayout(width: number) {
  return {
    surfaceColor: "#FFFFFF",
    primaryAccentWidth: width * 0.018,
    goldAccentWidth: width * 0.006,
    portraitPanelWidth: width * 0.34
  };
}

export function getBrandProductLogoAndFrameLayout(width: number, height: number) {
  const shortSide = getBrandProductTypographyScale(width, height);
  const logoWidth = width * 0.34;
  const logoHeight = height * 0.2;
  return {
    frameInsetX: width * 0.044,
    frameInsetY: shortSide * 0.055,
    frameLineWidth: Math.max(3, shortSide * 0.008),
    logoX: (width - logoWidth) / 2,
    logoY: height * 0.09,
    logoWidth,
    logoHeight
  };
}

export function getBrandProductContentLayout(isDocument: boolean, hasAttachment: boolean) {
  if (isDocument) {
    return hasAttachment
      ? { imageY: 0.37, imageHeight: 0.2, bodyY: 0.61, lineHeightScale: 0.022, maxLines: 5, contactNameY: 0.78, contactLineY: 0.91 }
      : { imageY: 0.37, imageHeight: 0.22, bodyY: 0.37, lineHeightScale: 0.034, maxLines: 18, contactNameY: 0.78, contactLineY: 0.91 };
  }
  return hasAttachment
    ? { imageY: 0.61, imageHeight: 0.14, bodyY: 0.78, lineHeightScale: 0.024, maxLines: 2, contactNameY: 0.87, contactLineY: 0.92 }
    : { imageY: 0.56, imageHeight: 0.22, bodyY: 0.65, lineHeightScale: 0.034, maxLines: 5, contactNameY: 0.82, contactLineY: 0.91 };
}

export function shouldRenderBrandProductSubtitle(subtitle: string, tagline: string) {
  const normalizedSubtitle = subtitle.trim();
  return Boolean(normalizedSubtitle && normalizedSubtitle !== tagline.trim());
}

function drawWrappedText(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  width: number,
  lineHeight: number,
  maxLines: number,
  align: CanvasTextAlign = "left"
) {
  context.textAlign = align;
  const { lines, truncated } = wrapBrandProductText(
    value,
    width,
    maxLines,
    text => context.measureText(text).width
  );
  if (truncated) {
    throw new Error("Nội dung ấn phẩm vượt quá giới hạn xem trước; hãy rút gọn nội dung trước khi xuất.");
  }
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight, width));
  return lines.length;
}

function renderEmployeeCard(
  canvas: HTMLCanvasElement,
  record: BrandProductRecord,
  brand: BrandIdentity,
  logoImage: HTMLImageElement | null,
  portraitImage: HTMLImageElement | null,
  side: BrandProductSide
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không thể tạo ảnh xem trước ấn phẩm.");

  const { width, height } = canvas;
  const cardLayout = getEmployeeCardLayout(width);
  if (side === "back") {
    context.fillStyle = cardLayout.surfaceColor;
    context.fillRect(0, 0, width, height);
    context.fillStyle = brand.primaryColor;
    context.fillRect(0, 0, cardLayout.primaryAccentWidth, height);
    context.fillStyle = brand.accentColor;
    context.fillRect(cardLayout.primaryAccentWidth, 0, cardLayout.goldAccentWidth, height);
    if (logoImage) drawContained(context, logoImage, width * 0.08, height * 0.05, width * 0.13, height * 0.14);
    context.textAlign = "left";
    context.fillStyle = brand.primaryColor;
    context.font = `bold ${Math.round(width * 0.025)}px "${brand.headingFont}", Georgia, serif`;
    context.fillText(brand.companyName, width * (logoImage ? 0.25 : 0.08), height * 0.145, width * (logoImage ? 0.67 : 0.84));
    context.fillStyle = brand.accentColor;
    context.fillRect(width * 0.08, height * 0.34, width * 0.84, Math.max(2, width * 0.002));
    context.fillStyle = brand.darkColor;
    context.font = `${Math.round(width * 0.019)}px "${brand.bodyFont}", Arial, sans-serif`;
    drawWrappedText(context, record.content || record.contactTitle || record.subtitle, width * 0.08, height * 0.48, width * 0.84, height * 0.065, 3);
    context.font = `${Math.round(width * 0.017)}px "${brand.bodyFont}", Arial, sans-serif`;
    const contactLine = [record.phone, record.email, record.website].filter(Boolean).join("  ·  ");
    if (contactLine) context.fillText(contactLine, width * 0.08, height * 0.81, width * 0.84);
    if (record.address) context.fillText(record.address, width * 0.08, height * 0.89, width * 0.84);
    context.fillStyle = brand.accentColor;
    context.fillRect(0, height * 0.98, width, height * 0.02);
    context.strokeStyle = brand.accentColor;
    context.lineWidth = Math.max(2, width * 0.003);
    context.strokeRect(1, 1, width - 2, height - 2);
    return canvas;
  }

  const panelWidth = cardLayout.portraitPanelWidth;
  context.fillStyle = cardLayout.surfaceColor;
  context.fillRect(0, 0, width, height);
  context.fillStyle = brand.primaryColor;
  context.fillRect(0, 0, cardLayout.primaryAccentWidth, height);
  context.fillStyle = brand.accentColor;
  context.fillRect(cardLayout.primaryAccentWidth, 0, cardLayout.goldAccentWidth, height);
  context.fillRect(0, height * 0.98, width, height * 0.02);

  if (portraitImage) {
    drawContained(context, portraitImage, width * 0.045, height * 0.12, panelWidth * 0.78, height * 0.7);
  } else {
    const radius = Math.min(panelWidth * 0.34, height * 0.2);
    context.beginPath();
    context.arc(panelWidth / 2, height * 0.46, radius, 0, Math.PI * 2);
    context.fillStyle = "#F9F9F7";
    context.fill();
    context.strokeStyle = brand.accentColor;
    context.lineWidth = Math.max(3, width * 0.008);
    context.stroke();
    context.fillStyle = brand.primaryColor;
    context.font = `bold ${Math.round(radius * 0.72)}px "${brand.headingFont}", Georgia, serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(getCardInitials(record.contactName), panelWidth / 2, height * 0.46);
    context.textBaseline = "alphabetic";
  }

  const contentX = width * 0.4;
  const contentWidth = width * 0.55;
  if (logoImage) drawContained(context, logoImage, contentX, height * 0.07, width * 0.13, height * 0.17);
  const companyX = contentX + (logoImage ? width * 0.15 : 0);
  const companyWidth = contentWidth - (logoImage ? width * 0.15 : 0);

  context.textAlign = "left";
  context.fillStyle = brand.primaryColor;
  context.font = `bold ${Math.round(width * 0.027)}px "${brand.headingFont}", Georgia, serif`;
  context.fillText(brand.companyName, companyX, height * 0.13, companyWidth);
  context.fillStyle = brand.accentColor;
  context.font = `bold ${Math.round(width * 0.018)}px "${brand.bodyFont}", Arial, sans-serif`;
  context.fillText("THẺ NHÂN VIÊN", contentX, height * (logoImage ? 0.31 : 0.22), contentWidth);

  context.fillStyle = brand.darkColor;
  context.font = `bold ${Math.round(width * 0.038)}px "${brand.headingFont}", Georgia, serif`;
  context.fillText(record.contactName || "Họ và tên nhân viên", contentX, height * 0.46, contentWidth);
  context.fillStyle = brand.primaryColor;
  context.font = `${Math.round(width * 0.023)}px "${brand.bodyFont}", Arial, sans-serif`;
  context.fillText(record.contactTitle || "Chức vụ", contentX, height * 0.55, contentWidth);

  context.fillStyle = brand.darkColor;
  context.font = `${Math.round(width * 0.018)}px "${brand.bodyFont}", Arial, sans-serif`;
  const contactLine = [record.phone, record.email].filter(Boolean).join(" · ");
  if (contactLine) context.fillText(contactLine, contentX, height * 0.72, contentWidth);
  if (record.website) context.fillText(record.website, contentX, height * 0.81, contentWidth);

  context.strokeStyle = brand.accentColor;
  context.lineWidth = Math.max(2, width * 0.003);
  context.strokeRect(1, 1, width - 2, height - 2);
  return canvas;
}

function renderBusinessCard(
  canvas: HTMLCanvasElement,
  record: BrandProductRecord,
  brand: BrandIdentity,
  logoImage: HTMLImageElement | null,
  side: BrandProductSide
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không thể tạo ảnh xem trước ấn phẩm.");

  const { width, height } = canvas;
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  context.fillStyle = brand.primaryColor;
  context.fillRect(0, 0, width * 0.035, height);
  context.fillStyle = brand.accentColor;
  context.fillRect(0, height * 0.95, width, height * 0.05);

  if (side === "back") {
    context.fillStyle = brand.primaryColor;
    context.fillRect(0, 0, width, height * 0.36);
    if (logoImage) drawContained(context, logoImage, width * 0.08, height * 0.08, width * 0.18, height * 0.2);
    context.textAlign = "left";
    context.fillStyle = "#FFFFFF";
    context.font = `bold ${Math.round(width * 0.025)}px "${brand.headingFont}", Georgia, serif`;
    context.fillText(brand.companyName, width * (logoImage ? 0.3 : 0.08), height * 0.18, width * (logoImage ? 0.62 : 0.84));
    context.font = `${Math.round(width * 0.015)}px "${brand.bodyFont}", Arial, sans-serif`;
    context.fillText(brand.tagline, width * (logoImage ? 0.3 : 0.08), height * 0.27, width * (logoImage ? 0.62 : 0.84));
    context.fillStyle = brand.darkColor;
    context.font = `${Math.round(width * 0.017)}px "${brand.bodyFont}", Arial, sans-serif`;
    if (record.address) context.fillText(record.address, width * 0.08, height * 0.58, width * 0.84);
    if (record.website) context.fillText(record.website, width * 0.08, height * 0.69, width * 0.84);
    const companyContacts = [brand.phone, brand.email].filter(Boolean).join("  ·  ");
    if (companyContacts) context.fillText(companyContacts, width * 0.08, height * 0.8, width * 0.84);
    context.fillStyle = brand.accentColor;
    context.fillRect(0, height * 0.95, width, height * 0.05);
    return canvas;
  }

  const left = width * 0.09;
  const contentWidth = width * 0.82;
  if (logoImage) drawContained(context, logoImage, left, height * 0.08, width * 0.16, height * 0.2);

  const companyX = left + (logoImage ? width * 0.19 : 0);
  context.textAlign = "left";
  context.fillStyle = brand.primaryColor;
  context.font = `bold ${Math.round(width * 0.023)}px "${brand.headingFont}", Georgia, serif`;
  context.fillText(brand.companyName, companyX, height * 0.17, width - companyX - left);
  context.fillStyle = brand.darkColor;
  context.font = `${Math.round(width * 0.014)}px "${brand.bodyFont}", Arial, sans-serif`;
  context.fillText(brand.tagline, companyX, height * 0.25, width - companyX - left);

  context.fillStyle = brand.accentColor;
  context.fillRect(left, height * 0.37, contentWidth, Math.max(2, width * 0.0015));

  context.fillStyle = brand.darkColor;
  context.font = `bold ${Math.round(width * 0.032)}px "${brand.headingFont}", Georgia, serif`;
  context.fillText(record.contactName || "Họ và tên", left, height * 0.58, contentWidth);
  context.fillStyle = brand.primaryColor;
  context.font = `${Math.round(width * 0.019)}px "${brand.bodyFont}", Arial, sans-serif`;
  context.fillText(record.contactTitle || "Chức vụ", left, height * 0.68, contentWidth);

  context.fillStyle = brand.darkColor;
  context.font = `${Math.round(width * 0.015)}px "${brand.bodyFont}", Arial, sans-serif`;
  context.fillText([record.phone, record.email].filter(Boolean).join("  ·  "), left, height * 0.81, contentWidth);
  context.fillText([record.website, record.address].filter(Boolean).join("  ·  "), left, height * 0.89, contentWidth);
  return canvas;
}

export async function renderBrandProductCanvas(
  product: BrandProductTemplate,
  record: BrandProductRecord,
  brand: BrandIdentity,
  side: BrandProductSide = "front",
  options: { purpose?: "preview" | "print" } = {}
) {
  await document.fonts?.ready;
  product = getBrandProductSize(product, record);
  const longestSide = 1500;
  const ratio = product.widthMm / product.heightMm;
  const canvas = document.createElement("canvas");
  const previewDimensions = {
    width: product.pixelWidth || Math.round(ratio >= 1 ? longestSide : longestSide * ratio),
    height: product.pixelHeight || Math.round(ratio >= 1 ? longestSide / ratio : longestSide)
  };
  const previewScale = Math.min(1, longestSide / Math.max(previewDimensions.width, previewDimensions.height));
  const dimensions = options.purpose === "print"
    ? getBrandProductCanvasDimensions(product)
    : {
      width: Math.max(1, Math.round(previewDimensions.width * previewScale)),
      height: Math.max(1, Math.round(previewDimensions.height * previewScale))
    };
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không thể tạo ảnh xem trước ấn phẩm.");

  const { width, height } = canvas;
  const margin = width * 0.08;
  const typographyScale = getBrandProductTypographyScale(width, height);
  const centerX = width / 2;
  const logoAndFrame = getBrandProductLogoAndFrameLayout(width, height);
  const isDocument = product.layout === "document";
  const isLight = isDocument || product.layout === "packaging";
  const background = isLight ? "#F9F9F7" : brand.primaryColor;
  const foreground = isLight ? brand.darkColor : "#FFFFFF";
  const renderSubtitle = shouldRenderBrandProductSubtitle(record.subtitle, brand.tagline);
  const contentLayout = getBrandProductContentLayout(isDocument, Boolean(record.assetUrl && isBrandProductImage(record)));
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  if (product.layout === "document") {
    context.fillStyle = brand.primaryColor;
    context.fillRect(0, 0, width, height * 0.012);
    context.fillStyle = brand.accentColor;
    context.fillRect(margin, height * 0.17, width - margin * 2, Math.max(2, width * 0.002));
  } else if (!["employee-card", "business-card"].includes(product.layout)) {
    context.strokeStyle = brand.accentColor;
    context.lineWidth = logoAndFrame.frameLineWidth;
    context.strokeRect(
      logoAndFrame.frameInsetX,
      logoAndFrame.frameInsetY,
      width - logoAndFrame.frameInsetX * 2,
      height - logoAndFrame.frameInsetY * 2
    );
  }

  const logoImage = brand.logoUrl ? await loadImage(brand.logoUrl) : null;
  const attachmentImage = record.assetUrl && isBrandProductImage(record)
    ? await loadImage(record.assetUrl)
    : null;
  if (product.layout === "employee-card") {
    return renderEmployeeCard(canvas, record, brand, logoImage, attachmentImage, side);
  }
  if (product.layout === "business-card") {
    return renderBusinessCard(canvas, record, brand, logoImage, side);
  }

  const logoWidth = isDocument ? width * 0.2 : logoAndFrame.logoWidth;
  const logoHeight = isDocument ? height * 0.1 : logoAndFrame.logoHeight;
  const logoX = isDocument ? margin : logoAndFrame.logoX;
  const logoY = isDocument ? height * 0.04 : logoAndFrame.logoY;
  if (logoImage) drawContained(context, logoImage, logoX, logoY, logoWidth, logoHeight);

  context.fillStyle = isDocument ? brand.primaryColor : foreground;
  context.font = `bold ${Math.round(typographyScale * 0.035)}px "${brand.headingFont}", Georgia, serif`;
  if (isDocument) {
    context.textAlign = "left";
    context.fillText(brand.companyName, margin + logoWidth + width * 0.025, height * 0.085, width - margin * 2 - logoWidth);
    context.font = `${Math.round(typographyScale * 0.016)}px "${brand.bodyFont}", Arial, sans-serif`;
    context.fillStyle = brand.darkColor;
    context.fillText(brand.tagline, margin + logoWidth + width * 0.025, height * 0.12, width - margin * 2 - logoWidth);
    context.font = `bold ${Math.round(typographyScale * 0.052)}px "${brand.headingFont}", Georgia, serif`;
    context.fillStyle = brand.darkColor;
    context.fillText(record.title || product.name, margin, height * 0.25, width - margin * 2);
    if (renderSubtitle) {
      context.font = `${Math.round(typographyScale * 0.025)}px "${brand.bodyFont}", Arial, sans-serif`;
      context.fillStyle = brand.primaryColor;
      context.fillText(record.subtitle, margin, height * 0.3, width - margin * 2);
    }
  } else {
    context.textAlign = "center";
    context.fillText(brand.companyName, centerX, logoY + logoHeight + height * 0.075, width - margin * 2);
    context.font = `${Math.round(typographyScale * 0.022)}px "${brand.bodyFont}", Arial, sans-serif`;
    context.fillStyle = foreground;
    context.fillText(brand.tagline, centerX, logoY + logoHeight + height * 0.115, width - margin * 2);
    context.font = `bold ${Math.round(typographyScale * (product.layout === "square" ? 0.07 : 0.06))}px "${brand.headingFont}", Georgia, serif`;
    context.fillStyle = foreground;
    context.fillText(record.title || product.name, centerX, height * 0.52, width - margin * 2);
    if (renderSubtitle) {
      context.font = `${Math.round(typographyScale * 0.028)}px "${brand.bodyFont}", Arial, sans-serif`;
      context.fillStyle = foreground;
      context.fillText(record.subtitle, centerX, height * 0.59, width - margin * 2);
    }
  }

  if (attachmentImage) {
    drawContained(
      context,
      attachmentImage,
      margin,
      height * contentLayout.imageY,
      width - margin * 2,
      height * contentLayout.imageHeight
    );
  }

  context.fillStyle = foreground;
  context.font = `${Math.round(typographyScale * 0.022)}px "${brand.bodyFont}", Arial, sans-serif`;
  const bodyWidth = width - margin * 2;
  const bodyLines = drawWrappedText(
    context,
    record.content,
    margin,
    height * contentLayout.bodyY,
    bodyWidth,
    typographyScale * contentLayout.lineHeightScale,
    contentLayout.maxLines
  );

  if (record.contactName || record.contactTitle) {
    context.fillStyle = isDocument ? brand.primaryColor : foreground;
    context.font = `bold ${Math.round(typographyScale * 0.024)}px "${brand.headingFont}", Georgia, serif`;
    context.textAlign = isDocument ? "left" : "center";
    context.fillText([record.contactName, record.contactTitle].filter(Boolean).join(" · "), isDocument ? margin : centerX, height * contentLayout.contactNameY, bodyWidth);
  }

  context.fillStyle = isDocument ? brand.darkColor : foreground;
  context.font = `${Math.round(typographyScale * 0.017)}px "${brand.bodyFont}", Arial, sans-serif`;
  const contactLine = [record.phone, record.email, record.website, record.address].filter(Boolean).join("   ·   ");
  context.textAlign = isDocument ? "left" : "center";
  context.fillText(contactLine || brand.legalName, isDocument ? margin : centerX, height * contentLayout.contactLineY, bodyWidth);
  context.fillStyle = brand.accentColor;
  context.fillRect(isDocument ? margin : centerX - width * 0.06, height * 0.95, isDocument ? width - margin * 2 : width * 0.12, Math.max(3, width * 0.004));

  if (record.content && bodyLines === 0) throw new Error("Nội dung ấn phẩm vượt quá giới hạn xem trước.");
  return canvas;
}
