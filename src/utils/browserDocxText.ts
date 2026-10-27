import JSZip from "jszip";

const WORD_NAMESPACE = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function readParagraphContent(node: Node): string {
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const element = node as Element;
  const localName = element.localName;
  if (element.namespaceURI === WORD_NAMESPACE) {
    if (localName === "t") return element.textContent || "";
    if (localName === "tab") return "\t";
    if (localName === "br" || localName === "cr") return "\n";
  }

  return Array.from(element.childNodes, readParagraphContent).join("");
}

export async function extractBrowserDocxText(input: ArrayBuffer): Promise<string> {
  if (typeof DOMParser === "undefined") {
    throw new Error("DOCX text extraction requires a browser XML parser");
  }

  const archive = await JSZip.loadAsync(input);
  const documentFile = archive.file("word/document.xml");
  if (!documentFile) {
    throw new TypeError("DOCX archive is missing word/document.xml");
  }

  const xml = new DOMParser().parseFromString(await documentFile.async("text"), "application/xml");
  if (xml.getElementsByTagName("parsererror").length > 0) {
    throw new TypeError("DOCX document.xml is not valid XML");
  }

  return Array.from(xml.getElementsByTagNameNS(WORD_NAMESPACE, "p"), readParagraphContent)
    .filter(paragraph => paragraph.length > 0)
    .join("\n");
}
