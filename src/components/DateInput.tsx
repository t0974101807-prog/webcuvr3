import { useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";
import { formatDateDDMMYYYY, normalizeDateOnly } from "../utils/dateFormat";

type DateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
};

function toIsoDate(value: string): string {
  return normalizeDateOnly(value) || normalizeDateOnly(value.slice(0, 10)) || "";
}

function toVietnameseDate(value: string): string {
  return formatDateDDMMYYYY(toIsoDate(value)) || value;
}

export default function DateInput({ value = "", onChange, onBlur, className, min, max, ...props }: DateInputProps) {
  const textInputRef = useRef<HTMLInputElement>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(() => toVietnameseDate(value));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setDraft(toVietnameseDate(value));
    setInvalid(false);
    textInputRef.current?.setCustomValidity("");
  }, [value]);

  const validateDraft = (nextDraft: string, input: HTMLInputElement | null) => {
    const isoDate = toIsoDate(nextDraft);
    const invalidDate = Boolean(nextDraft.trim()) && !isoDate;
    const outOfRange = Boolean(isoDate && ((min && isoDate < min) || (max && isoDate > max)));
    const hasError = invalidDate || outOfRange;
    setInvalid(hasError);
    input?.setCustomValidity(
      invalidDate
        ? "Nhập ngày hợp lệ theo định dạng dd/mm/yyyy."
        : outOfRange
          ? "Ngày nằm ngoài khoảng cho phép."
          : "",
    );
    return { isoDate, hasError };
  };

  const emitChange = (isoDate: string, event: ChangeEvent<HTMLInputElement>) => {
    const target = new Proxy(event.target, {
      get(targetElement, property, receiver) {
        return property === "value" ? isoDate : Reflect.get(targetElement, property, receiver);
      },
    });
    onChange?.({ ...event, target } as ChangeEvent<HTMLInputElement>);
  };

  const handleTextChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextDraft = event.target.value;
    setDraft(nextDraft);
    const { isoDate, hasError } = validateDraft(nextDraft, event.currentTarget);
    if (!nextDraft.trim() || (isoDate && !hasError)) emitChange(isoDate, event);
  };

  const handlePickerChange = (event: ChangeEvent<HTMLInputElement>) => {
    const isoDate = event.target.value;
    setDraft(toVietnameseDate(isoDate));
    setInvalid(false);
    textInputRef.current?.setCustomValidity("");
    emitChange(isoDate, event);
  };

  return (
    <span className="relative flex min-w-0 items-center">
      <input
        {...props}
        ref={textInputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        value={draft}
        onChange={handleTextChange}
        onBlur={(event) => {
          validateDraft(draft, event.currentTarget);
          onBlur?.(event);
        }}
        aria-invalid={invalid || undefined}
        className={`${className || ""} pr-10`}
      />
      <input
        ref={datePickerRef}
        type="date"
        value={toIsoDate(value)}
        min={min}
        max={max}
        onChange={handlePickerChange}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute right-9 h-px w-px opacity-0"
      />
      <button
        type="button"
        disabled={props.disabled}
        aria-label="Mở lịch chọn ngày"
        onClick={() => {
          const picker = datePickerRef.current;
          if (!picker) return;
          if (picker.showPicker) picker.showPicker();
          else picker.click();
        }}
        className="absolute right-2 rounded p-1 text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <CalendarDays size={16} />
      </button>
    </span>
  );
}
