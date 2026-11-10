import { useMemo, useState } from "react";
import { Check, SpellCheck } from "lucide-react";
import { applyTextCorrections, suggestTextCorrections } from "../utils/textCorrection";

type Props = {
  value: string;
  onApply: (value: string) => void;
};

export default function TextCorrectionReview({ value, onApply }: Props) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestions = useMemo(() => suggestTextCorrections(value), [value]);

  if (!suggestions.length) {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => setShowSuggestions(true)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-700"
        >
          <SpellCheck size={14} /> Kiểm tra chính tả
        </button>
        {showSuggestions && (
          <p role="status" className="text-xs text-slate-500">
            Không tìm thấy lỗi trong danh sách kiểm tra tự động. Vui lòng rà soát lại nội dung pháp lý.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{showSuggestions ? "Đề xuất sửa chính tả" : `Tìm thấy ${suggestions.length} đề xuất`}</strong>
        <button
          type="button"
          onClick={() => setShowSuggestions(current => !current)}
          className="font-semibold underline"
        >
          {showSuggestions ? "Ẩn" : "Xem đề xuất"}
        </button>
      </div>
      {showSuggestions && (
        <>
          <ul className="mt-2 space-y-1">
            {suggestions.map((suggestion, index) => (
              <li key={`${suggestion.start}-${suggestion.end}-${index}`}>
                <span className="line-through">{suggestion.original}</span>
                {" → "}
                <strong>{suggestion.replacement}</strong>
                <span className="ml-1 text-amber-800">({suggestion.reason})</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              onApply(applyTextCorrections(value, suggestions));
              setShowSuggestions(false);
            }}
            className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-700 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-800"
          >
            <Check size={13} /> Áp dụng đề xuất
          </button>
          <p className="mt-2 text-amber-800">Chỉ áp dụng sau khi bạn xác nhận; nội dung pháp lý không tự sửa.</p>
        </>
      )}
    </div>
  );
}
