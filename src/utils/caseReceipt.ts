export interface CaseReceiptDocument {
  name: string;
  type: string;
  quantity: string;
}

export interface CaseReceiptDraft {
  caseCode: string;
  caseTitle: string;
  category: string;
  caseContent: string;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  receivedBy: string;
  receivedDate: string;
  receivedTime: string;
  documents: CaseReceiptDocument[];
  expectedReturnDate: string;
  expectedReturnTime: string;
  notes: string;
}

function localDateTime(now: Date): { date: string; time: string } {
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

function asText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function getDocuments(record: Record<string, unknown>): CaseReceiptDocument[] {
  const contractDetails = record.contractDetails && typeof record.contractDetails === "object"
    ? record.contractDetails as Record<string, unknown>
    : {};
  const attachments = [
    ...(Array.isArray(record.attachments) ? record.attachments : []),
    ...(Array.isArray(contractDetails.attachments) ? contractDetails.attachments : []),
  ];
  const documents = attachments.flatMap((attachment) => {
    if (!attachment || typeof attachment !== "object") return [];
    const item = attachment as Record<string, unknown>;
    const name = asText(item.originalName) || asText(item.name) || asText(item.filename);
    if (!name) return [];
    const type = asText(item.type) || name.split(".").pop()?.toUpperCase() || "Tài liệu";
    return [{ name, type, quantity: "1" }];
  });
  return documents;
}

export function createCaseReceiptDraft(
  record: Record<string, unknown>,
  user?: Record<string, unknown> | null,
  now = new Date(),
): CaseReceiptDraft {
  const contractDetails = record.contractDetails && typeof record.contractDetails === "object"
    ? record.contractDetails as Record<string, unknown>
    : {};
  const dateTime = localDateTime(now);
  const caseCode = [
    record.code,
    record.caseCode,
    record.case_code,
    record.systemId,
    record.system_id,
    record.id,
  ].map(asText).find(Boolean) || "";

  return {
    caseCode,
    caseTitle: asText(record.title) || asText(record.name),
    category: asText(record.category) || asText(record.practice_area) || asText(record.module),
    caseContent: asText(record.caseDescription)
      || asText(record.description)
      || asText(contractDetails.requestContent)
      || asText(record.title)
      || asText(record.name),
    clientName: asText(record.clientName) || asText(record.client) || asText(contractDetails.requesterName),
    clientPhone: asText(record.clientPhone) || asText(contractDetails.requesterPhone),
    clientAddress: asText(record.clientAddress) || asText(contractDetails.requesterAddress),
    receivedBy: asText(user?.name) || asText(user?.username) || asText(record.mainAssignee),
    receivedDate: dateTime.date,
    receivedTime: dateTime.time,
    documents: getDocuments(record),
    expectedReturnDate: "",
    expectedReturnTime: "",
    notes: "",
  };
}

export function restoreCaseReceiptDraft(
  record: Record<string, unknown>,
  user?: Record<string, unknown> | null,
  now = new Date(),
): CaseReceiptDraft {
  const defaults = createCaseReceiptDraft(record, user, now);
  const savedReceipt = record.caseReceipt && typeof record.caseReceipt === "object"
    ? record.caseReceipt as Record<string, unknown>
    : {};
  const savedDraft = savedReceipt.draft && typeof savedReceipt.draft === "object"
    ? savedReceipt.draft as Record<string, unknown>
    : {};
  const savedDocuments = Array.isArray(savedDraft.documents)
    ? savedDraft.documents.flatMap((document) => {
      if (!document || typeof document !== "object") return [];
      const item = document as Record<string, unknown>;
      return [{
        name: asText(item.name),
        type: asText(item.type),
        quantity: asText(item.quantity) || "1",
      }];
    })
    : defaults.documents;

  return {
    ...defaults,
    receivedBy: asText(savedDraft.receivedBy) || defaults.receivedBy,
    receivedDate: asText(savedDraft.receivedDate) || defaults.receivedDate,
    receivedTime: asText(savedDraft.receivedTime) || defaults.receivedTime,
    documents: savedDocuments,
    expectedReturnDate: asText(savedDraft.expectedReturnDate),
    expectedReturnTime: asText(savedDraft.expectedReturnTime),
    notes: asText(savedDraft.notes),
  };
}
