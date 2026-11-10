export type TextCorrectionSuggestion = {
  start: number;
  end: number;
  original: string;
  replacement: string;
  reason: string;
};

const VIETNAMESE_CORRECTIONS: Array<[RegExp, string, string]> = [
  [/(?<![\p{L}\p{N}_])vụ viêc(?![\p{L}\p{N}_])/giu, "vụ việc", "Lỗi dấu trong cụm từ thông dụng"],
  [/(?<![\p{L}\p{N}_])luât sư(?![\p{L}\p{N}_])/giu, "luật sư", "Lỗi dấu trong cụm từ thông dụng"],
  [/(?<![\p{L}\p{N}_])trich yếu(?![\p{L}\p{N}_])/giu, "trích yếu", "Thiếu dấu tiếng Việt"],
  [/(?<![\p{L}\p{N}_])trích yéu(?![\p{L}\p{N}_])/giu, "trích yếu", "Sai dấu tiếng Việt"],
  [/(?<![\p{L}\p{N}_])hô sơ(?![\p{L}\p{N}_])/giu, "hồ sơ", "Sai dấu tiếng Việt"],
  [/(?<![\p{L}\p{N}_])khach hàng(?![\p{L}\p{N}_])/giu, "khách hàng", "Thiếu dấu tiếng Việt"],
  [/(?<![\p{L}\p{N}_])ngày thang năm(?![\p{L}\p{N}_])/giu, "ngày tháng năm", "Thiếu dấu tiếng Việt"],
];

function preserveCase(original: string, replacement: string): string {
  if (original === original.toLocaleUpperCase("vi-VN")) return replacement.toLocaleUpperCase("vi-VN");
  if (original[0] === original[0]?.toLocaleUpperCase("vi-VN")) {
    return replacement[0].toLocaleUpperCase("vi-VN") + replacement.slice(1);
  }
  return replacement;
}

export function suggestTextCorrections(text: string): TextCorrectionSuggestion[] {
  const suggestions: TextCorrectionSuggestion[] = [];
  for (const [pattern, replacement, reason] of VIETNAMESE_CORRECTIONS) {
    for (const match of text.matchAll(pattern)) {
      if (match.index === undefined || !match[0]) continue;
      suggestions.push({
        start: match.index,
        end: match.index + match[0].length,
        original: match[0],
        replacement: preserveCase(match[0], replacement),
        reason,
      });
    }
  }
  return suggestions.sort((left, right) => left.start - right.start);
}

export function applyTextCorrections(text: string, suggestions: TextCorrectionSuggestion[]): string {
  let result = text;
  for (const suggestion of [...suggestions].sort((left, right) => right.start - left.start)) {
    if (
      suggestion.start < 0
      || suggestion.end > result.length
      || suggestion.start >= suggestion.end
      || result.slice(suggestion.start, suggestion.end) !== suggestion.original
    ) {
      throw new Error("Đề xuất sửa văn bản đã cũ; vui lòng kiểm tra lại nội dung.");
    }
    result = `${result.slice(0, suggestion.start)}${suggestion.replacement}${result.slice(suggestion.end)}`;
  }
  return result;
}
