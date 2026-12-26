import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

export type MeetingMinutesDocxInput = {
  title: string;
  sourceFilename?: string;
  createdAt?: string;
  content: string;
};

function safeText(value: string, fallback: string): string {
  const text = value.trim();
  return text || fallback;
}

export async function createMeetingMinutesDocx(input: MeetingMinutesDocxInput): Promise<Blob> {
  const title = safeText(input.title, "BIÊN BẢN CUỘC HỌP");
  const contentLines = input.content.replace(/\r\n?/g, "\n").split("\n");
  const document = new Document({
    sections: [{
      properties: {
        page: {
          margin: {
            top: 1134,
            right: 1134,
            bottom: 1134,
            left: 1701,
          },
        },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [new TextRun({ text: title.toUpperCase(), bold: true, font: "Times New Roman", size: 28 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 360 },
          children: [new TextRun({ text: "CÔNG TY LUẬT TRÁCH NHIỆM HỮU HẠN ÁNH DƯƠNG", bold: true, font: "Times New Roman", size: 24 })],
        }),
        new Paragraph({
          spacing: { after: 180 },
          children: [new TextRun({ text: `Tiêu đề: ${title}`, font: "Times New Roman", size: 26 })],
        }),
        input.sourceFilename ? new Paragraph({
          spacing: { after: 180 },
          children: [new TextRun({ text: `Nguồn: ${input.sourceFilename}`, italics: true, font: "Times New Roman", size: 24 })],
        }) : new Paragraph({ text: "", spacing: { after: 180 } }),
        input.createdAt ? new Paragraph({
          spacing: { after: 360 },
          children: [new TextRun({ text: `Ngày lập: ${input.createdAt}`, font: "Times New Roman", size: 24 })],
        }) : new Paragraph({ text: "", spacing: { after: 360 } }),
        ...contentLines.map(line => new Paragraph({
          spacing: { after: 120, line: 360 },
          children: [new TextRun({ text: line || " ", font: "Times New Roman", size: 26 })],
        })),
        new Paragraph({
          pageBreakBefore: true,
          alignment: AlignmentType.RIGHT,
          children: [new TextRun({ text: "Người lập biên bản", bold: true, font: "Times New Roman", size: 26 })],
        }),
      ],
    }],
  });

  return Packer.toBlob(document);
}
