import { OfficeParser } from "officeparser";

export async function extractDocxText(input: Buffer | ArrayBuffer): Promise<string> {
  const document = await OfficeParser.parseOffice(input, { fileType: "docx" });
  const { value } = await document.to("text", {
    includeImages: false,
    textConfig: { preserveLayout: false, renderNotes: false },
  });

  if (typeof value !== "string") {
    throw new TypeError("DOCX parser returned a non-text result");
  }
  return value;
}
