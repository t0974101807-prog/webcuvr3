import { SystemDataAccess } from "../system/data-access/SystemDataAccess";

const getRecordPayload = (documentData: any, documentId: string) => {
  let record = documentData?.data;
  if (typeof record === "string") {
    try {
      record = JSON.parse(record);
    } catch {
      return null;
    }
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    record = documentData;
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) return null;
  return { ...record, id: String(record.id || documentId) };
};

const getRecordTimestamp = (record: any): number | null => {
  const value = record?.updated_at || record?.updatedAt || record?.modified_at || record?.modifiedAt;
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
};

export function applyFirestoreRecordChange(
  changeType: "added" | "modified" | "removed",
  documentId: string,
  documentData?: any,
  initialSnapshot = false,
): boolean {
  const id = String(documentId || "").trim();
  if (!id) return false;

  if (changeType === "removed") {
    SystemDataAccess.deleteRecord(id);
    return true;
  }

  const incomingRecord = getRecordPayload(documentData, id);
  if (!incomingRecord) return false;

  if (initialSnapshot) {
    const currentRecord = SystemDataAccess.getRecordById(incomingRecord.id);
    if (currentRecord) {
      const currentTimestamp = getRecordTimestamp(currentRecord);
      const incomingTimestamp = getRecordTimestamp(incomingRecord);
      if (currentTimestamp === null || incomingTimestamp === null || incomingTimestamp <= currentTimestamp) {
        return false;
      }
    }
  }

  SystemDataAccess.saveRecord(incomingRecord);
  return true;
}