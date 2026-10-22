import JSZip from "jszip";
import { DOMParser } from "@xmldom/xmldom";

const WORD_NAMESPACE = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

interface XmlNode {
  nodeType: number;
  namespaceURI: string | null;
  localName: string | null;
  textContent: string | null;
  childNodes: {
    length: number;
    item(index: number): XmlNode | null;
  };
}

interface XmlDocument {
  getElementsByTagNameNS(namespaceURI: string, localName: string): {
    length: number;
    item(index: number): XmlNode | null;
  };
}

function readParagraphText(paragraph: XmlNode): string {
  const parts: string[] = [];

  function visit(node: XmlNode): void {
    if (node.nodeType !== 1) return;

    if (node.namespaceURI === WORD_NAMESPACE) {
      if (node.localName === "t") {
        parts.push(node.textContent || "");
        return;
      }
      if (node.localName === "tab") {
        parts.push("\t");
        return;
      }
      if (node.localName === "br" || node.localName === "cr") {
        parts.push("\n");
        return;
      }
    }

    for (let index = 0; index < node.childNodes.length; index += 1) {
      const child = node.childNodes.item(index);
      if (child) visit(child);
    }
  }

  visit(paragraph);
  return parts.join("");
}

export async function extractDocxText(data: ArrayBuffer | Uint8Array): Promise<string> {
  const archive = await JSZip.loadAsync(data);
  const documentXml = archive.file("word/document.xml");
  if (!documentXml) {
    throw new Error("DOCX archive is missing word/document.xml");
  }
  const xml = await documentXml.async("string");
  let parseError: string | undefined;
  let parsed: XmlDocument;
  try {
    parsed = new DOMParser({
      onError: (level, message) => {
        if (level !== "warning") parseError = message;
      },
    }).parseFromString(xml, "application/xml");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid DOCX document XML: ${message}`);
  }
  if (parseError) {
    throw new Error(`Invalid DOCX document XML: ${parseError}`);
  }
  const paragraphs = parsed.getElementsByTagNameNS(WORD_NAMESPACE, "p");
  const text: string[] = [];

  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs.item(index);
    if (paragraph) text.push(readParagraphText(paragraph));
  }

  return text.join("\n");
}
