import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

export interface DropdownOption {
  label: string;
  value: string;
}

interface DropdownWithSearchProps {
  label: string;
  placeholder: string;
  options: (string | DropdownOption)[];
  value?: string;
  onChange: (value: string) => void;
  searchPlaceholder?: string;
  disabled?: boolean;
  autoOpenTrigger?: unknown;
}

export default function DropdownWithSearch({
  label,
  placeholder,
  options,
  value,
  onChange,
  searchPlaceholder = "Nhập tìm kiếm...",
  disabled = false,
  autoOpenTrigger,
}: DropdownWithSearchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoOpenTrigger && !disabled) {
      setIsOpen(true);
      setSearch("");
    }
  }, [autoOpenTrigger, disabled]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const normalizedOptions = useMemo(() => options.map((option) => typeof option === "string" ? { label: option, value: option } : option), [options]);
  const filteredOptions = useMemo(() => normalizedOptions.filter((option) => option.label.toLowerCase().includes(search.toLowerCase())), [normalizedOptions, search]);
  const displayLabel = useMemo(() => {
    if (value === undefined || value === null) return placeholder;
    return normalizedOptions.find((option) => option.value === value)?.label || placeholder;
  }, [normalizedOptions, value, placeholder]);

  return (
    <div className={`flex flex-col space-y-1 relative ${disabled ? "opacity-60" : ""}`} ref={dropdownRef}>
      <label className="text-white text-xs font-semibold mb-1">{label}</label>
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => { if (!disabled) { setIsOpen((open) => !open); setSearch(""); } }}
          className={`w-full border border-slate-300 rounded-lg pl-3 pr-10 py-2 text-left text-sm flex justify-between items-center shadow-sm h-10 ${disabled ? "bg-slate-100 cursor-not-allowed text-slate-400" : "bg-white text-slate-800 cursor-pointer"}`}
        >
          <span className="truncate">{displayLabel}</span>
          <span className="absolute right-3 top-3 text-slate-400">
            {isOpen ? <span className="block w-3 h-3 bg-slate-500" /> : <span className="block w-3 h-3 bg-slate-400" />}
          </span>
        </button>
      </div>
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-60 flex flex-col overflow-hidden">
          <div className="p-2 border-b border-slate-100 flex items-center bg-slate-50">
            <Search size={14} className="text-slate-400 mr-2" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchPlaceholder}
              className="flex-1 bg-transparent outline-none text-sm"
              autoFocus
            />
          </div>
          <div className="overflow-y-auto flex-1 py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 text-center">Không tìm thấy kết quả nào</div>
            ) : filteredOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => { onChange(option.value); setIsOpen(false); setSearch(""); }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
