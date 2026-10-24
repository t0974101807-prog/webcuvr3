export const DEFAULT_BLACKLIST_KEYWORDS = [
  "tham nhũng",
  "hối lộ",
  "trễ hạn",
  "từ chối",
  "sai sót",
  "đình chỉ",
  "kháng cáo quá hạn",
  "vi phạm",
  "xung đột lợi ích"
];

export function normalizeBlacklistKeyword(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

export function normalizeBlacklistKeywords(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.reduce<string[]>((keywords, candidate) => {
    if (typeof candidate !== "string") return keywords;
    const keyword = candidate.trim().replace(/\s+/g, " ");
    const normalized = normalizeBlacklistKeyword(keyword);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      keywords.push(keyword);
    }
    return keywords;
  }, []);
}

export function parseBlacklistKeywords(saved: string | null): string[] {
  if (saved === null) return [...DEFAULT_BLACKLIST_KEYWORDS];
  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed)) throw new TypeError("Blacklist settings must be a JSON array.");
  return normalizeBlacklistKeywords(parsed);
}

export function findBlacklistKeywordMatches(text: unknown, keywords: unknown): string[] {
  const searchableText = normalizeBlacklistKeyword(typeof text === "string" ? text : "");
  if (!searchableText) return [];
  return normalizeBlacklistKeywords(keywords).filter((keyword) =>
    searchableText.includes(normalizeBlacklistKeyword(keyword))
  );
}

export const getRecordBlacklistViolations = (record: any): string[] => {
  const stages = Array.isArray(record?.stages) ? record.stages : [];
  const textToScan = [
    record?.title,
    record?.client,
    record?.caseDescription,
    record?.generalNotes,
    record?.status,
    record?.mainAssignee,
    ...stages.flatMap((stage: any) => [stage?.name, stage?.notes])
  ].filter((value): value is string => typeof value === "string").join(" ");

  let blacklist: string[];
  try {
    blacklist = parseBlacklistKeywords(localStorage.getItem("blacklist_keywords"));
  } catch (error) {
    console.error("Unable to read the local blacklist; scanning with the default keywords.", error);
    blacklist = [...DEFAULT_BLACKLIST_KEYWORDS];
  }
  return findBlacklistKeywordMatches(textToScan, blacklist);
};
