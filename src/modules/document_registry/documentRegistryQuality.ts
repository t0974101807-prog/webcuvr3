export const DOCUMENT_TEXT_MATCH_THRESHOLD = 0.9;

export type DocumentTextComparison = {
  matches: boolean;
  coverage: number;
  comparedKeywords: string[];
  missingKeywords: string[];
};

function normalizedTokens(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLocaleLowerCase("vi-VN")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function tokenCounts(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

export function compareDocumentText(referenceText: string, uploadedText: string): DocumentTextComparison {
  const referenceTokens = normalizedTokens(referenceText);
  const uploadedTokens = normalizedTokens(uploadedText);
  if (referenceTokens.length === 0 || uploadedTokens.length === 0) {
    return { matches: false, coverage: 0, comparedKeywords: [], missingKeywords: [] };
  }

  const referenceCounts = tokenCounts(referenceTokens);
  const uploadedCounts = tokenCounts(uploadedTokens);
  let sharedTokenCount = 0;
  const missingKeywords: string[] = [];

  for (const [token, referenceCount] of referenceCounts) {
    const uploadedCount = uploadedCounts.get(token) ?? 0;
    sharedTokenCount += Math.min(referenceCount, uploadedCount);
    if (uploadedCount < referenceCount) missingKeywords.push(token);
  }

  const coverage = (2 * sharedTokenCount) / (referenceTokens.length + uploadedTokens.length);
  return {
    matches: coverage >= DOCUMENT_TEXT_MATCH_THRESHOLD,
    coverage,
    comparedKeywords: [...referenceCounts.keys()].slice(0, 50),
    missingKeywords: missingKeywords.slice(0, 20),
  };
}
