import React from "react";
import { Copy, Edit3, Play, Plus, Trash2 } from "lucide-react";
import type { AutomationRule } from "../../types/iot";

type AutomationRulesViewProps = {
  rules: AutomationRule[];
  onAdd: () => void;
  onExecute: (rule: AutomationRule) => void;
  onEdit: (rule: AutomationRule) => void;
  onDuplicate: (rule: AutomationRule) => void;
  onDelete: (ruleId: string) => void;
  onToggle: (ruleId: string) => void;
};

export function AutomationRulesView({
  rules,
  onAdd,
  onExecute,
  onEdit,
  onDuplicate,
  onDelete,
  onToggle,
}: AutomationRulesViewProps) {
  return (
    <section aria-labelledby="iot-automation-heading" className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-800 pb-3 mb-4">
          <div>
            <h3 id="iot-automation-heading" className="font-bold text-white text-lg">
              Động cơ Luật & Kịch bản tự động (If-Then Rules)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Xây dựng kịch bản tự động hóa văn phòng không dây bằng giao diện trực quan,
              liên kết dữ liệu cảm biến với role hành động vật lý.
            </p>
          </div>
          <button
            type="button"
            onClick={onAdd}
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg transition"
          >
            <Plus aria-hidden="true" className="w-4 h-4" /> Thêm kịch bản mới
          </button>
        </div>

        <div className="space-y-4">
          {rules.length === 0 ? (
            <p role="status" className="text-center py-10 text-slate-400 text-xs">
              Chưa có kịch bản tự động nào được thiết lập. Hãy thêm kịch bản mới!
            </p>
          ) : (
            rules.map((rule) => (
              <article
                key={rule.id}
                className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono bg-indigo-500/10 text-indigo-400 px-1.5 py-0.5 rounded font-bold">
                      {rule.id}
                    </span>
                    <h4 className="font-bold text-white text-sm">{rule.name}</h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mt-1">
                    <span className="text-indigo-300 font-semibold">IF</span>
                    <span className="bg-slate-900 px-2 py-0.5 rounded font-mono border border-slate-800">{rule.triggerDevice}</span>
                    <span>({rule.triggerParam})</span>
                    <span className="text-indigo-300 font-bold">{rule.operator}</span>
                    <span className="bg-slate-900 px-2 py-0.5 rounded font-mono border border-slate-800">{rule.triggerValue}</span>
                    <span className="text-indigo-300 font-semibold">THEN</span>
                    <span className="bg-slate-900 px-2 py-0.5 rounded font-mono border border-slate-800">{rule.actionDevice}</span>
                    <span className="text-emerald-300 font-bold">({rule.actionCommand})</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-auto">
                  <button
                    type="button"
                    onClick={() => onExecute(rule)}
                    aria-label={`Chạy thử kịch bản ${rule.name}`}
                    className="p-1.5 text-slate-300 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    title="Chạy thử nghiệm kịch bản"
                  >
                    <Play aria-hidden="true" className="w-4 h-4 fill-emerald-500/20" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(rule)}
                    aria-label={`Chỉnh sửa kịch bản ${rule.name}`}
                    className="p-1.5 text-slate-300 hover:text-indigo-300 hover:bg-indigo-500/10 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    title="Chỉnh sửa kịch bản"
                  >
                    <Edit3 aria-hidden="true" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(rule)}
                    aria-label={`Sao chép kịch bản ${rule.name}`}
                    className="p-1.5 text-slate-300 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    title="Sao chép kịch bản"
                  >
                    <Copy aria-hidden="true" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(rule.id)}
                    aria-label={`Xóa kịch bản ${rule.name}`}
                    className="p-1.5 text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    title="Xóa kịch bản"
                  >
                    <Trash2 aria-hidden="true" className="w-4 h-4" />
                  </button>

                  <span className="h-5 w-px bg-slate-700 mx-1.5" aria-hidden="true" />
                  <span className={`text-[10px] font-bold ${rule.active ? "text-emerald-300" : "text-slate-300"}`}>
                    {rule.active ? "ĐANG BẬT" : "ĐÃ TẮT"}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={`Bật kịch bản ${rule.name}`}
                    aria-checked={rule.active}
                    onClick={() => onToggle(rule.id)}
                    className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      rule.active ? "bg-indigo-600 justify-end" : "bg-slate-700 justify-start"
                    }`}
                  >
                    <span aria-hidden="true" className="w-5 h-5 rounded-full bg-white shadow-md block" />
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
