import React from "react";
import { CheckSquare, X } from "lucide-react";

interface MeetingAddTaskModalProps {
  open: boolean;
  caseCode: string;
  title: string;
  assignee: string;
  onTitleChange: (value: string) => void;
  onAssigneeChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export default function MeetingAddTaskModal({
  open,
  caseCode,
  title,
  assignee,
  onTitleChange,
  onAssigneeChange,
  onClose,
  onSave,
}: MeetingAddTaskModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-slate-800 rounded-2xl p-5 max-w-md w-full space-y-4">
        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
          <h4 className="font-bold text-sm text-white flex items-center gap-2">
            <CheckSquare size={16} className="text-indigo-400" />Giao Task Mới Từ Cuộc Họp ({caseCode})
          </h4>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={16} /></button>
        </div>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1 font-medium">Nội dung công việc</label>
            <input
              type="text"
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="Ví dụ: Lập công văn yêu cầu thanh toán đợt 2"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-200"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1 font-medium">Người chịu trách nhiệm</label>
            <select
              value={assignee}
              onChange={(event) => onAssigneeChange(event.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-200"
            >
              <option value="Luật sư Nguyễn Văn A">Luật sư Nguyễn Văn A</option>
              <option value="Luật sư Lê Hoàn">Luật sư Lê Hoàn</option>
              <option value="Trợ lý pháp lý Mai">Trợ lý pháp lý Mai</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-medium">Hủy</button>
            <button type="button" onClick={onSave} className="px-5 py-2 bg-indigo-600 text-white font-bold rounded-xl">Lưu Task & Đồng Bộ Lịch</button>
          </div>
        </div>
      </div>
    </div>
  );
}
