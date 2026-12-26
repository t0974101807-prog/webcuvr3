import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectWithSearchProps {
  value: string;
  onChange: (value: string) => void;
  options: (string | SelectOption)[];
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
}

export default function SelectWithSearch({
  value,
  onChange,
  options,
  placeholder = "Chọn...",
  searchPlaceholder = "Tìm kiếm...",
  className = "",
}: SelectWithSearchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      const timeout = window.setTimeout(() => searchInputRef.current?.focus(), 50);
      return () => window.clearTimeout(timeout);
    }
    setSearchQuery("");
  }, [isOpen]);

  const normalizedOptions = useMemo<SelectOption[]>(() => options.map((option) =>
    typeof option === "string" ? { label: option, value: option } : option,
  ), [options]);

  const selectedLabel = useMemo(() => {
    const found = normalizedOptions.find((option) => option.value === value);
    return found?.label || value || placeholder;
  }, [value, normalizedOptions, placeholder]);

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return normalizedOptions;
    const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return normalizedOptions.filter((option) => normalize(option.label).includes(normalize(searchQuery)));
  }, [searchQuery, normalizedOptions]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-lg border border-slate-200 outline-none bg-white hover:border-slate-300 text-left flex items-center justify-between font-semibold text-slate-800 transition-all cursor-pointer shadow-sm min-h-[42px]"
      >
        <span className="truncate">{selectedLabel}</span>
        <span className="text-slate-400 shrink-0 ml-2">
          {isOpen ? <span className="w-3 h-3 block bg-slate-500" /> : <span className="w-3 h-3 block bg-slate-400" />}
        </span>
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col animate-fade-in max-h-72">
          <div className="p-2 border-b border-slate-100 bg-slate-50/50 flex items-center gap-1.5">
            <span className="text-slate-400 pl-1.5 shrink-0"><Search size={14} /></span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className="w-full text-xs sm:text-sm py-1.5 pr-2 outline-none bg-transparent text-slate-800 placeholder-slate-400 font-semibold"
            />
          </div>
          <ul className="overflow-y-auto divide-y divide-slate-100 text-xs sm:text-sm flex-1">
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-3 text-slate-400 italic text-center">Không tìm thấy kết quả nào khớp</li>
            ) : filteredOptions.map((option) => (
              <li
                key={`${option.value}-${option.label}`}
                onClick={() => { onChange(option.value); setIsOpen(false); }}
                className={`px-4 py-2.5 cursor-pointer hover:bg-indigo-50/60 hover:text-indigo-950 font-medium transition-colors ${option.value === value ? "bg-indigo-50 text-indigo-700 font-bold border-l-2 border-indigo-600 pl-3.5" : "text-slate-700"}`}
              >
                {option.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
