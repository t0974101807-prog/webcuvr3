import { isCanonicalSystemId, normalizeRecordIdentity } from "../../utils/recordIdentity";
export { createUniqueSystemId, normalizeRecordIdentity } from "../../utils/recordIdentity";

export const getRecordBusinessDomain = (record: Record<string, unknown>) => {
  const candidates = [
    record.module,
    record.domain,
    record.practice_area,
    record.category,
    record.type,
    record.caseType,
  ];
  const normalize = (value: unknown) => String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const domains: Record<string, string[]> = {
    litigation: ["litigation", "tranh tung", "hinh su", "dan su", "hanh chinh", "khieu nai", "phuc tham", "criminal", "civil"],
    consultation: ["consultation", "tu van", "advisory", "counseling"],
    representation: ["representation", "dai dien", "ngoai to tung"],
    compliance: ["compliance", "phap che", "noi bo", "tuan thu"],
    arbitration: ["arbitration", "mediation", "trong tai", "hoa giai"],
  };

  for (const candidate of candidates) {
    const value = normalize(candidate);
    if (!value) continue;
    const matchedDomain = Object.entries(domains).find(([, terms]) =>
      terms.some((term) => value === term || value.startsWith(`${term} `))
    );
    if (matchedDomain) return matchedDomain[0];
  }
  return null;
};

export const dedupeRecordsById = (records: any[] = []) => {
  const aliases = new Map<string, any>();
  const uniqueRecords: any[] = [];

  for (const item of records) {
    if (!item) continue;

    const normalizedItem = normalizeRecordIdentity(item);
    const keyValues = isCanonicalSystemId(normalizedItem.systemId)
      ? [normalizedItem.systemId]
      : [item.id, item.systemId, item.contractId];
    const keys = keyValues
      .map((value) => String(value ?? "").trim())
      .filter(Boolean);
    if (keys.length === 0) continue;

    const existing = keys.map((key) => aliases.get(key)).find(Boolean);
    if (existing) {
      for (const key of keys) aliases.set(key, existing);
      continue;
    }

    uniqueRecords.push(normalizedItem);
    for (const key of keys) aliases.set(key, normalizedItem);
  }

  return uniqueRecords;
};

export const filterLitigationRecords = (records: any[] = []) => records.filter((record) => {
  const practiceArea = record.practice_area;
  if (practiceArea && practiceArea !== "tranh_tung") return false;

  const category = record.category ? String(record.category).toLowerCase().trim() : "";
  return !["tư vấn", "đại diện", "nội bộ", "trọng tài", "hòa giải"]
    .some((label) => category.includes(label));
});

const collectComparableRecordIds = (value: any): string[] => {
  if (value === null || value === undefined) return [];

  const raw = String(value).trim();
  if (!raw) return [];

  const normalized = new Set<string>();

  normalized.add(raw);
  normalized.add(raw.toLowerCase());
  normalized.add(raw.toUpperCase());

  const noSpace = raw.replace(/\s+/g, "");
  normalized.add(noSpace);
  normalized.add(noSpace.toLowerCase());
  normalized.add(noSpace.toUpperCase());

  const hsStripped = raw.replace(/^HS-?/i, "").replace(/^HS/i, "").replace(/^-+/, "");
  if (hsStripped) {
    normalized.add(hsStripped);
    normalized.add(`HS-${hsStripped}`);
    normalized.add(`HS${hsStripped}`);
  }

  if (!/^HS-?/i.test(raw)) {
    normalized.add(`HS-${raw}`);
    normalized.add(`HS${raw}`);
  }

  return Array.from(normalized).filter(Boolean);
};

export const filterDeletedRecords = (records: any[] = [], deletedIds: string[] = []) => {
  if (!Array.isArray(records)) return [];

  const blocked = new Set(
    (deletedIds || [])
      .flatMap((id) => collectComparableRecordIds(id))
      .filter(Boolean)
      .map((value) => value.toUpperCase())
  );

  return records.filter((item: any) => {
    const matchSet = new Set(
      [
        item?.id,
        item?.systemId,
        item?.contractId,
        item?.masterId,
        item?.caseId,
        item?.case_id,
        item?.caseCode,
        item?.case_code,
        item?.recordId,
      ]
        .flatMap((value) => collectComparableRecordIds(value))
        .filter(Boolean)
        .map((value) => value.toUpperCase())
    );

    return !Array.from(matchSet).some((value) => blocked.has(value));
  });
};

export const matchesRecordSearchText = (record: any, query: string) => {
  if (!query) return true;

  const q = query.toLowerCase();
  return (
    (record?.title && record.title.toLowerCase().includes(q)) ||
    (record?.client && record.client.toLowerCase().includes(q)) ||
    (record?.mainAssignee && record.mainAssignee.toLowerCase().includes(q)) ||
    (record?.category && record.category.toLowerCase().includes(q)) ||
    (record?.status && record.status.toLowerCase().includes(q))
  );
};

export const isRecordCompleted = (record: any) => {
  const status = String(record?.status || "").toLowerCase();
  return status.includes("hoàn thành") || status.includes("completed") || status.includes("done");
};
