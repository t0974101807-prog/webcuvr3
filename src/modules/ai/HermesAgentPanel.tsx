import { useEffect, useMemo, useState } from "react";
import { Bot, Check, Clock3, FileText, RefreshCw, Send, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { fetchApi } from "../../utils/api";
import { mapRoleToDb } from "../../utils/role";

type Workflow = "case_research" | "document_draft" | "case_update" | "scheduled_report";
type Proposal = {
  id: string;
  type: "case_status" | "report_schedule";
  caseId: string | null;
  payload: Record<string, unknown>;
  expiresAt: string;
  state?: "approved" | "rejected";
};
type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: Array<{ caseId: string; fileId: string; filename: string; excerpt: string }>;
  proposal?: Proposal;
};

const WORKFLOW_OPTIONS: Array<{ value: Workflow; label: string }> = [
  { value: "case_research", label: "Nghiên cứu hồ sơ" },
  { value: "document_draft", label: "Soạn bản nháp" },
  { value: "case_update", label: "Đề xuất cập nhật hồ sơ" },
  { value: "scheduled_report", label: "Báo cáo định kỳ" },
];

export default function HermesAgentPanel({
  currentUser,
  records,
}: {
  currentUser?: any;
  records: any[];
}) {
  const [workflow, setWorkflow] = useState<Workflow>("case_research");
  const [caseId, setCaseId] = useState("");
  const [cadence, setCadence] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Tôi là Hermes Agent. Hãy chọn quy trình và hồ sơ được phân quyền. Mọi thay đổi sẽ chờ bạn duyệt trước khi ghi vào hệ thống." },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [showReports, setShowReports] = useState(false);
  const [reportsRefreshToken, setReportsRefreshToken] = useState(0);
  const [reports, setReports] = useState<Array<{ id: string; content: string; status: string; created_at: string }>>([]);
  const [actionError, setActionError] = useState("");
  const canSchedule = ["admin", "director"].includes(mapRoleToDb(currentUser?.role));

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""))),
    [records],
  );

  useEffect(() => {
    let active = true;
    fetchApi("/api/ai/hermes/status")
      .then(async response => {
        const data = await response.json();
        if (active) setIsAvailable(Boolean(response.ok && data.available && data.safe));
      })
      .catch(() => {
        if (active) setIsAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!showReports || !canSchedule) return;
    fetchApi("/api/ai/hermes/reports")
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Không thể tải báo cáo.");
        setReports(Array.isArray(data.reports) ? data.reports : []);
      })
      .catch(error => setActionError(error instanceof Error ? error.message : "Không thể tải báo cáo."));
  }, [showReports, canSchedule, reportsRefreshToken]);

  const handleSend = async () => {
    const userPrompt = prompt.trim();
    if (!userPrompt || isLoading) return;
    if (workflow !== "scheduled_report" && !caseId) {
      setActionError("Hãy chọn hồ sơ trước khi gửi yêu cầu.");
      return;
    }

    setActionError("");
    setPrompt("");
    setMessages(previous => [...previous, { role: "user", content: userPrompt }]);
    setIsLoading(true);
    try {
      const history = messages.slice(-8).map(message => ({
        role: message.role,
        content: message.content,
      }));
      const response = await fetchApi("/api/ai/hermes/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflow,
          prompt: userPrompt,
          ...(workflow !== "scheduled_report" ? { caseId } : { cadence }),
          history,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Hermes Agent không thể hoàn tất yêu cầu.");
      setMessages(previous => [...previous, {
        role: "assistant",
        content: data.text || "Không có phản hồi.",
        sources: Array.isArray(data.sources) ? data.sources : [],
        proposal: data.proposal || undefined,
      }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Hermes Agent không thể hoàn tất yêu cầu.";
      setMessages(previous => [...previous, { role: "assistant", content: `⚠️ ${message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProposal = async (proposal: Proposal, action: "approve" | "reject") => {
    setActionError("");
    try {
      const response = await fetchApi(`/api/ai/hermes/proposals/${encodeURIComponent(proposal.id)}/${action}`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể xử lý đề xuất.");
      setMessages(previous => previous.map(message => message.proposal?.id === proposal.id
        ? { ...message, proposal: { ...message.proposal, state: action === "approve" ? "approved" : "rejected" } }
        : message));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Không thể xử lý đề xuất.");
    }
  };

  const requiresCase = workflow !== "scheduled_report";
  const isAdmin = canSchedule;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-slate-50">
      <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Bot size={16} className="text-[var(--color-primary)]" />
            Hermes Agent
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowReports(value => !value)}
              className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
            >
              <FileText size={13} />
              {showReports ? "Ẩn báo cáo" : "Báo cáo"}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-medium text-slate-500">
            Quy trình
            <select
              value={workflow}
              onChange={event => {
                setWorkflow(event.target.value as Workflow);
                setActionError("");
              }}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
            >
              {WORKFLOW_OPTIONS.filter(option => option.value !== "scheduled_report" || isAdmin).map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {requiresCase ? (
            <label className="text-[11px] font-medium text-slate-500">
              Hồ sơ được phân quyền
              <select
                value={caseId}
                onChange={event => setCaseId(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
              >
                <option value="">Chọn hồ sơ...</option>
                {sortedRecords.map(record => (
                  <option key={record.id} value={String(record.id)}>
                    {[record.code, record.title].filter(Boolean).join(" - ") || String(record.id)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="text-[11px] font-medium text-slate-500">
              Chu kỳ báo cáo
              <select
                value={cadence}
                onChange={event => setCadence(event.target.value as typeof cadence)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
              >
                <option value="daily">Hàng ngày</option>
                <option value="weekly">Hàng tuần</option>
                <option value="monthly">Hàng tháng</option>
              </select>
            </label>
          )}
        </div>
        <p className="text-[10px] leading-relaxed text-slate-500">
          Dữ liệu hồ sơ được gửi đến model provider đã cấu hình trong Hermes. Hermes không có quyền chạy lệnh hoặc tự sửa dữ liệu.
        </p>
        {isAvailable === false && (
          <p className="rounded-md bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
            Hermes chưa sẵn sàng hoặc API toolset chưa được tắt an toàn. Hãy kiểm tra cấu hình triển khai.
          </p>
        )}
      </div>

      {showReports && isAdmin && (
        <div className="max-h-36 shrink-0 space-y-2 overflow-y-auto border-b border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            Báo cáo gần đây
            <button
              type="button"
              title="Tải lại báo cáo"
              onClick={() => setReportsRefreshToken(value => value + 1)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <RefreshCw size={13} />
            </button>
          </div>
          {reports.length ? reports.map(report => (
            <details key={report.id} className="rounded border border-slate-100 p-2 text-xs">
              <summary className="cursor-pointer text-slate-600">
                {new Date(report.created_at).toLocaleString()} · {report.status === "success" ? "Hoàn tất" : "Lỗi"}
              </summary>
              <div className="prose prose-xs mt-2 max-w-none text-slate-700">
                <ReactMarkdown>{report.content}</ReactMarkdown>
              </div>
            </details>
          )) : <p className="text-xs text-slate-500">Chưa có báo cáo được tạo.</p>}
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {messages.map((message, index) => (
          <div key={`${index}-${message.role}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[92%] rounded-xl px-3 py-2 text-xs shadow-sm ${
              message.role === "user" ? "bg-[var(--color-primary)] text-white" : "border border-slate-100 bg-white text-slate-800"
            }`}>
              {message.role === "assistant"
                ? <div className="prose prose-xs max-w-none text-slate-800"><ReactMarkdown>{message.content}</ReactMarkdown></div>
                : <div className="whitespace-pre-wrap">{message.content}</div>}
              {!!message.sources?.length && (
                <details className="mt-2 border-t border-slate-100 pt-2 text-[10px] text-slate-600">
                  <summary className="cursor-pointer font-semibold">Nguồn hồ sơ ({message.sources.length})</summary>
                  {message.sources.map(source => (
                    <div key={source.fileId} className="mt-1 rounded bg-slate-50 p-1.5">
                      <strong>{source.filename}</strong>
                      <p>{source.excerpt}</p>
                    </div>
                  ))}
                </details>
              )}
              {message.proposal && (
                <div className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-950">
                  <div className="flex items-center gap-1 font-semibold">
                    <Clock3 size={13} />
                    {message.proposal.type === "case_status" ? "Đề xuất thay đổi trạng thái" : "Đề xuất lịch báo cáo"}
                  </div>
                  <p>
                    {message.proposal.type === "case_status"
                      ? `Hồ sơ ${message.proposal.caseId}: ${String(message.proposal.payload.expectedStatus || "—")} → ${String(message.proposal.payload.status || "")}`
                      : `Tạo báo cáo ${message.proposal.payload.cadence === "daily" ? "hàng ngày" : message.proposal.payload.cadence === "monthly" ? "hàng tháng" : "hàng tuần"}.`}
                  </p>
                  {message.proposal.state ? (
                    <p className="font-semibold">{message.proposal.state === "approved" ? "Đã duyệt." : "Đã từ chối."}</p>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleProposal(message.proposal!, "approve")}
                        className="flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-white hover:bg-emerald-800"
                      >
                        <Check size={12} /> Duyệt
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleProposal(message.proposal!, "reject")}
                        className="flex items-center gap-1 rounded border border-amber-300 px-2 py-1 hover:bg-amber-100"
                      >
                        <X size={12} /> Từ chối
                      </button>
                    </div>
                  )}
                  <p className="text-[10px]">Hết hạn: {new Date(message.proposal.expiresAt).toLocaleString()}</p>
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && <div className="animate-pulse text-xs text-slate-500">Hermes đang xử lý yêu cầu...</div>}
      </div>

      <div className="shrink-0 space-y-2 border-t border-slate-200 bg-white p-3">
        {actionError && <p className="text-[11px] text-red-700">{actionError}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={prompt}
            onChange={event => setPrompt(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Mô tả yêu cầu... (Ctrl+Enter để gửi)"
            rows={2}
            maxLength={4000}
            disabled={isLoading || isAvailable === false}
            className="min-w-0 flex-1 resize-none rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[var(--color-primary)] disabled:bg-slate-100"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!prompt.trim() || isLoading || isAvailable === false}
            className="rounded-lg bg-[var(--color-primary)] p-2.5 text-white hover:opacity-90 disabled:opacity-40"
            title="Gửi yêu cầu"
          >
            <Send size={15} />
          </button>
        </div>
        <p className="text-center text-[10px] text-slate-400">Câu trả lời cần được kiểm tra bởi luật sư; chỉ các thao tác được duyệt mới được ghi nhận.</p>
      </div>
    </div>
  );
}
