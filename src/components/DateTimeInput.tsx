import { useEffect, useRef, useState } from "react";
import DateInput from "./DateInput";

type DateTimeInputProps = {
  id?: string;
  value?: string;
  min?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  onChange: (value: string) => void;
};

function splitDateTime(value = ""): [string, string] {
  const [date = "", time = ""] = value.replace(" ", "T").split("T");
  return [date, time.slice(0, 5)];
}

export default function DateTimeInput({
  id,
  value = "",
  min,
  required,
  disabled,
  className,
  onChange,
}: DateTimeInputProps) {
  const [date, time] = splitDateTime(value);
  const [draftDate, setDraftDate] = useState(date);
  const [draftTime, setDraftTime] = useState(time);
  const timeInputRef = useRef<HTMLInputElement>(null);
  const [minimumDate, minimumTime] = splitDateTime(min);
  const isBeforeMinimum = Boolean(
    min && draftDate && draftTime && `${draftDate}T${draftTime}` < min,
  );

  useEffect(() => {
    setDraftDate(date);
    setDraftTime(time);
  }, [date, time]);

  useEffect(() => {
    timeInputRef.current?.setCustomValidity(
      isBeforeMinimum ? "Thời gian phải bằng hoặc sau thời điểm tối thiểu." : "",
    );
  }, [isBeforeMinimum]);

  return (
    <div className="grid w-full grid-cols-[minmax(0,1.35fr)_minmax(6rem,0.65fr)] gap-2">
      <DateInput
        id={id}
        required={required}
        disabled={disabled}
        min={minimumDate || undefined}
        value={draftDate}
        onChange={(event) => {
          const nextDate = event.target.value;
          setDraftDate(nextDate);
          onChange(nextDate && draftTime ? `${nextDate}T${draftTime}` : "");
        }}
        className={className}
      />
      <input
        ref={timeInputRef}
        id={id ? `${id}-time` : undefined}
        type="time"
        required={required}
        disabled={disabled}
        min={draftDate === minimumDate ? minimumTime : undefined}
        value={draftTime}
        onChange={(event) => {
          const nextTime = event.target.value;
          setDraftTime(nextTime);
          onChange(draftDate && nextTime ? `${draftDate}T${nextTime}` : "");
        }}
        className={className}
        aria-invalid={isBeforeMinimum || undefined}
        title={isBeforeMinimum ? "Thời gian phải bằng hoặc sau thời điểm tối thiểu." : undefined}
      />
    </div>
  );
}
