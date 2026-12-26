import React from "react";
import { FileText, X } from "lucide-react";

interface MeetingNotesModalProps {
  open: boolean;
  notes: string;
  onNotesChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export default function MeetingNotesModal({ open, notes, onNotesChange, onClose, onSave }: MeetingNotesModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl p-5 max-w-lg w-full space-y-4">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h4 className="font-bold text-sm text-white flex items-center gap-2"><FileText size={16} className="text-indigo-400" />Ghi Chú Nhanh Trong Cuộc Họp</h4>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={16} /></button>
        </div>
        <textarea
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          rows={8}
          className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <div className="flex justify-end">
          <button onClick={onSave} className="px-4 py-2 bg-indigo-600 text-white font-bold text-xs rounded-xl cursor-pointer">Lưu Ghi Chú & Đồng Bộ Hồ Sơ</button>
        </div>
      </div>
    </div>
  );
}
