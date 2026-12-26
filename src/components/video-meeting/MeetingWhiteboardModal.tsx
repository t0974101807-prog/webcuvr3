import React from "react";
import { Edit3, X } from "lucide-react";

interface MeetingWhiteboardModalProps {
  open: boolean;
  notes: string[];
  newItem: string;
  onNewItemChange: (value: string) => void;
  onAdd: () => void;
  onClose: () => void;
}

export default function MeetingWhiteboardModal({
  open,
  notes,
  newItem,
  onNewItemChange,
  onAdd,
  onClose,
}: MeetingWhiteboardModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl p-5 max-w-2xl w-full space-y-4">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h4 className="font-bold text-sm text-white flex items-center gap-2">
            <Edit3 size={16} className="text-indigo-400" />
            Bảng Trắng Trực Tuyến (Interactive Legal Whiteboard)
          </h4>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={16} /></button>
        </div>
        <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 h-64 overflow-y-auto space-y-2">
          {notes.map((note, index) => (
            <div key={`${index}-${note}`} className="p-2.5 bg-indigo-950/40 border border-indigo-500/30 rounded-lg text-xs text-indigo-200">
              📌 {note}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newItem}
            onChange={(event) => onNewItemChange(event.target.value)}
            placeholder="Nhập ghi chú lên bảng trắng..."
            className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white"
          />
          <button onClick={onAdd} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold">Thêm note</button>
        </div>
      </div>
    </div>
  );
}
