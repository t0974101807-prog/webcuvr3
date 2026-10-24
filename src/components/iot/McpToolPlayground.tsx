import React from "react";
import { Play, RefreshCw, ShieldAlert, Terminal } from "lucide-react";

export type McpToolOption = {
  name: string;
  category: string;
  description: string;
  requiredPermission: string;
  dangerous?: boolean;
};

type McpToolResult = Record<string, unknown>;

type McpToolPlaygroundProps = {
  tools: McpToolOption[];
  selectedTool: string;
  argumentsJson: string;
  executing: boolean;
  simulateFault: boolean;
  result: McpToolResult | null;
  onToolChange: (tool: string) => void;
  onArgumentsChange: (value: string) => void;
  onSimulateFaultChange: (enabled: boolean) => void;
  onExecute: () => void;
};

function isMcpArgumentsObject(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

export function McpToolPlayground({
  tools,
  selectedTool,
  argumentsJson,
  executing,
  simulateFault,
  result,
  onToolChange,
  onArgumentsChange,
  onSimulateFaultChange,
  onExecute,
}: McpToolPlaygroundProps) {
  const selected = tools.find((tool) => tool.name === selectedTool);
  const validArguments = isMcpArgumentsObject(argumentsJson);
  const canExecute = Boolean(selected && validArguments && !executing);

  return (
    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
      <div className="flex justify-between items-center border-b border-slate-800 pb-3">
        <h4 className="font-bold text-white text-sm flex items-center gap-2">
          <Terminal aria-hidden="true" className="w-4.5 h-4.5 text-indigo-400" />
          MCP Playgrounds (Tool Runner)
        </h4>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-400 font-bold uppercase">Giả lập lỗi kết nối:</span>
          <button
            type="button"
            role="switch"
            aria-label="Giả lập lỗi kết nối MCP"
            aria-checked={simulateFault}
            onClick={() => onSimulateFaultChange(!simulateFault)}
            className={`w-10 h-5.5 rounded-full transition-colors relative flex items-center p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              simulateFault ? "bg-rose-600 justify-end" : "bg-slate-700 justify-start"
            }`}
            title="Simulate Timeout Error to test Fault Tolerance"
          >
            <span aria-hidden="true" className="w-4.5 h-4.5 rounded-full bg-white shadow-md block" />
          </button>
        </div>
      </div>

      <div className="space-y-4 text-xs">
        <div>
          <label htmlFor="mcp-tool-select" className="block text-slate-400 font-semibold mb-1.5">
            Chọn Công cụ MCP (MCP Tools)
          </label>
          <select
            id="mcp-tool-select"
            value={selectedTool}
            onChange={(event) => onToolChange(event.target.value)}
            disabled={tools.length === 0}
            className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl font-bold font-mono focus:border-indigo-500 focus:outline-none text-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {tools.map((tool) => (
              <option key={tool.name} value={tool.name} className="font-mono bg-slate-900">
                [{tool.category}] {tool.name}
              </option>
            ))}
          </select>
        </div>

        {tools.length === 0 ? (
          <p role="status" className="p-3 bg-amber-950/30 border border-amber-500/20 rounded-xl text-amber-200">
            Chưa tải được danh sách công cụ MCP. Kiểm tra trạng thái API rồi tải lại.
          </p>
        ) : selected ? (
          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
            <p className="text-[11px] text-slate-300 font-medium leading-relaxed">{selected.description}</p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-[10px] font-mono">
              <span className="px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-400 rounded-md">
                Quyền: {selected.requiredPermission}
              </span>
              {selected.dangerous && (
                <span className="px-2 py-0.5 bg-rose-500/10 text-rose-400 border border-rose-500/25 rounded-md font-bold flex items-center gap-1">
                  <ShieldAlert aria-hidden="true" className="w-3 h-3" />
                  NGUY HIỂM / YÊU CẦU CONFIRMED
                </span>
              )}
            </div>
          </div>
        ) : (
          <p role="alert" className="text-amber-200">Công cụ MCP đã chọn không còn khả dụng.</p>
        )}

        <div>
          <label htmlFor="mcp-arguments" className="block text-slate-400 font-semibold mb-1.5">
            Đối số JSON Payload (Arguments)
          </label>
          <textarea
            id="mcp-arguments"
            rows={6}
            value={argumentsJson}
            onChange={(event) => onArgumentsChange(event.target.value)}
            aria-invalid={!validArguments}
            aria-describedby="mcp-arguments-status"
            className="w-full p-3 bg-slate-950 border border-slate-800 text-white font-mono rounded-xl focus:border-indigo-500 focus:outline-none resize-none leading-relaxed"
          />
          {!validArguments && (
            <p id="mcp-arguments-status" role="alert" className="mt-1.5 text-rose-300">
              Đối số phải là JSON hợp lệ dạng object, ví dụ {"{}"}.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onExecute}
          disabled={!canExecute}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {executing ? (
            <>
              <RefreshCw aria-hidden="true" className="w-4 h-4 animate-spin" />
              Đang thực thi lệnh...
            </>
          ) : (
            <>
              <Play aria-hidden="true" className="w-4 h-4 fill-white/10" />
              Thực thi MCP Tool qua API
            </>
          )}
        </button>

        {result && (
          <div className="space-y-1.5">
            <p className="block text-slate-400 font-semibold">Kết quả phản hồi (Response Payload)</p>
            <div className={`p-4 rounded-xl border font-mono text-[10px] overflow-x-auto leading-relaxed max-h-[220px] ${
              result.success
                ? "bg-emerald-950/15 border-emerald-500/25 text-emerald-400"
                : "bg-rose-950/15 border-rose-500/25 text-rose-400"
            }`}>
              <pre className="text-left">{JSON.stringify(result, null, 2)}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
