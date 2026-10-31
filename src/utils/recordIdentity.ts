import { formatCaseCode } from "./formatCaseCode";

const SYSTEM_ID_PATTERN = /^\d{10}$/;

export const isCanonicalSystemId = (value: unknown): value is string =>
  typeof value === "string" && SYSTEM_ID_PATTERN.test(value.trim());

export const normalizeRecordIdentity = <T extends Record<string, unknown>>(record: T): T & {
  systemId: string;
  code?: string;
  caseCode?: string;
} => {
  const id = String(record.id ?? "").trim();
  const systemId = String(record.systemId ?? record.system_id ?? "").trim();
  const caseCode = [record.code, record.caseCode, record.case_code, systemId, id]
    .map((value) => formatCaseCode(typeof value === "string" ? value : undefined))
    .find((value) => value !== "—");
  const canonicalSystemId = [systemId, id]
    .map((value) => String(value ?? "").trim())
    .find(isCanonicalSystemId) || systemId || id;

  return {
    ...record,
    systemId: canonicalSystemId,
    ...(caseCode ? { code: caseCode, caseCode } : {}),
  };
};

export const createUniqueSystemId = (
  records: Array<Record<string, unknown>>,
  createCandidate: () => string = () => {
    if (!globalThis.crypto?.getRandomValues) {
      throw new Error("Secure random number generation is unavailable.");
    }
    const bytes = new Uint8Array(5);
    globalThis.crypto.getRandomValues(bytes);
    const randomValue = BigInt(`0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`);
    return (randomValue % 10_000_000_000n).toString().padStart(10, "0");
  },
) => {
  const usedIds = new Set(
    records.flatMap((record) => [record.systemId, record.system_id, record.id])
      .map((value) => String(value ?? "").trim())
      .filter(isCanonicalSystemId),
  );

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = String(createCandidate()).trim();
    if (isCanonicalSystemId(candidate) && !usedIds.has(candidate)) return candidate;
  }
  throw new Error("Could not generate a unique 10-digit system ID.");
};

export const resolveRecordIdentityForSave = (
  records: Array<Record<string, unknown>>,
  existingRecord: Record<string, unknown> | null,
  requestedSystemId?: unknown,
  createCandidate?: () => string,
): { id: string; systemId: string } => {
  const existingId = String(existingRecord?.id ?? "").trim();
  const otherRecords = existingRecord
    ? records.filter((record) => String(record.id ?? "") !== existingId)
    : records;
  const usedIds = new Set(
    otherRecords.flatMap((record) => [record.systemId, record.system_id, record.id])
      .map((value) => String(value ?? "").trim())
      .filter(isCanonicalSystemId),
  );
  const candidates = [
    existingRecord?.systemId,
    requestedSystemId,
    existingRecord?.id,
  ];
  const systemId = candidates
    .map((value) => String(value ?? "").trim())
    .find((value) => isCanonicalSystemId(value) && !usedIds.has(value))
    || createUniqueSystemId(otherRecords, createCandidate);

  return {
    id: existingRecord ? existingId || systemId : systemId,
    systemId,
  };
};
