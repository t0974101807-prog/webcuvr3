import html2canvas from "html2canvas";
import type { Options } from "html2canvas";

const colorProperties = [
  "color",
  "background-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "text-decoration-color",
  "text-shadow",
  "box-shadow",
  "background-image",
  "fill",
  "stroke",
  "caret-color",
  "column-rule-color",
  "-webkit-text-stroke-color",
];
const modernColorPattern = /(?:oklab|oklch)\([^)]*\)/gi;

function normalizeModernColors(clonedDocument: Document) {
  const view = clonedDocument.defaultView;
  if (!view) return;

  const rasterCanvas = clonedDocument.createElement("canvas");
  rasterCanvas.width = 1;
  rasterCanvas.height = 1;
  const context = rasterCanvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;

  const toRgba = (color: string) => {
    if (!view.CSS.supports("color", color)) return color;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "rgba(0, 0, 0, 0)";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
  };

  clonedDocument.querySelectorAll<HTMLElement>("*").forEach(element => {
    const computed = view.getComputedStyle(element);
    for (const property of colorProperties) {
      const value = computed.getPropertyValue(property);
      if (!modernColorPattern.test(value)) {
        modernColorPattern.lastIndex = 0;
        continue;
      }
      modernColorPattern.lastIndex = 0;
      const normalized = value.replace(modernColorPattern, toRgba);
      modernColorPattern.lastIndex = 0;
      element.style.setProperty(property, normalized, "important");
    }
  });
}

export function captureCanvas(element: HTMLElement, options: Partial<Options> = {}) {
  const onClone = options.onclone;
  return html2canvas(element, {
    ...options,
    onclone: (clonedDocument, clonedElement) => {
      onClone?.(clonedDocument, clonedElement);
      normalizeModernColors(clonedDocument);
    },
  });
}
