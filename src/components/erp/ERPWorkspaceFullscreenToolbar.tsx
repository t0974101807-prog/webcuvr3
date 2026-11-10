import React from "react";
import { Maximize2, Minimize2 } from "lucide-react";

interface ERPWorkspaceFullscreenToolbarProps {
  isFullscreen: boolean;
  language: "vi" | "en";
  onToggle: () => void;
}

export default function ERPWorkspaceFullscreenToolbar({
  isFullscreen,
  language,
  onToggle,
}: ERPWorkspaceFullscreenToolbarProps) {
  return (
    <button
      onClick={onToggle}
      aria-label={isFullscreen
        ? (language === "vi" ? "Thu nhỏ" : "Minimize")
        : (language === "vi" ? "Toàn màn hình" : "Fullscreen")}
      className="flex items-center gap-1.5 rounded-xl border border-slate-200/50 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm transition-all hover:bg-slate-100 hover:text-slate-800 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
    >
      {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
      <span>{isFullscreen
        ? (language === "vi" ? "Thu nhỏ" : "Minimize")
        : (language === "vi" ? "Toàn màn hình" : "Fullscreen")}
      </span>
    </button>
  );
}
