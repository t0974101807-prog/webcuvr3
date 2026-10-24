import React from "react";
import { Database, ShieldAlert } from "lucide-react";

export type McpPermissionRecord = {
  id: number | string;
  role: string;
  permission: string;
};

export type McpAuditRecord = {
  id: number | string;
  timestamp: string;
  user_email: string | null;
  ai_agent: string | null;
  mcp_tool: string;
  command: string | null;
  result: string | null;
  success: boolean | number;
};

type McpAccessAuditViewProps = {
  permissions: McpPermissionRecord[];
  auditLogs: McpAuditRecord[];
};

function formatAuditTime(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? "Thời gian không hợp lệ"
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function McpAccessAuditView({ permissions, auditLogs }: McpAccessAuditViewProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <section
        aria-labelledby="mcp-permissions-heading"
        className="xl:col-span-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
            <ShieldAlert aria-hidden="true" className="w-4.5 h-4.5 text-indigo-400" />
            <h3 id="mcp-permissions-heading" className="font-bold text-white text-sm">
              Bảng Phân Quyền MCP Tool Quyền Thực Tế
            </h3>
          </div>

          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {permissions.length === 0 ? (
              <p role="status" className="py-6 text-center text-slate-400 text-xs">
                Chưa có dữ liệu phân quyền MCP.
              </p>
            ) : (
              permissions.map((permission) => (
                <div
                  key={permission.id}
                  className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 text-xs"
                >
                  <div className="flex items-center justify-between gap-3 font-bold">
                    <span className="text-indigo-400 uppercase">{permission.role}</span>
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 text-[9px] font-mono rounded text-slate-300">
                      {permission.permission}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="mcp-audit-heading"
        className="xl:col-span-8 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Database aria-hidden="true" className="w-4.5 h-4.5 text-indigo-400" />
              <h3 id="mcp-audit-heading" className="font-bold text-white text-sm">
                Nhật ký Audit Log Thực Thi Thiết bị & MCP
              </h3>
            </div>
            <span className="text-[9px] font-extrabold uppercase font-mono tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-full">
              Cơ chế bảo mật cao
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-[11px] text-slate-300">
              <thead className="bg-slate-950 font-extrabold text-[9px] text-slate-500 uppercase tracking-widest border-b border-slate-800">
                <tr>
                  <th scope="col" className="py-2.5 px-3">Thời gian</th>
                  <th scope="col" className="py-2.5 px-3">Tài khoản / Agent</th>
                  <th scope="col" className="py-2.5 px-3">Công cụ</th>
                  <th scope="col" className="py-2.5 px-3">Lệnh</th>
                  <th scope="col" className="py-2.5 px-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850 bg-slate-950/40">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-mono text-xs">
                      Chưa ghi nhận hoạt động thực thi nào.
                    </td>
                  </tr>
                ) : (
                  auditLogs.slice(0, 10).map((log) => {
                    const succeeded = Boolean(log.success);
                    return (
                      <tr key={log.id} className="hover:bg-slate-800/30 transition font-mono">
                        <td className="py-2 px-3 text-[10px] text-slate-400 whitespace-nowrap">
                          {formatAuditTime(log.timestamp)}
                        </td>
                        <td className="py-2 px-3 text-[10px]">
                          <div className="font-semibold text-[11px] text-slate-300">
                            {log.user_email || "Không rõ tài khoản"}
                          </div>
                          {log.ai_agent && (
                            <div className="text-[9px] text-indigo-300">{log.ai_agent}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-200 text-[10px]">
                          {log.mcp_tool}
                        </td>
                        <td
                          className="py-2 px-3 text-[10px] text-slate-400 max-w-56 truncate"
                          title={log.command || log.result || ""}
                        >
                          {log.command || log.result || "—"}
                        </td>
                        <td className="py-2 px-3">
                          <span className={`inline-flex items-center text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                            succeeded
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                          }`}>
                            {succeeded ? "SUCCESS" : "FAILED"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
