import { useEffect, useMemo, useState } from "react";
import { Bot, Send } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { fetchApi } from "../../utils/api";
import { FRAMEWORK_AGENT_IDS, type FrameworkAgentId } from "./frameworkAgentTypes";

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: Array<{ fileId: string; filename: string; excerpt: string }>;
};
const AGENT_LABELS: Record<FrameworkAgentId, string> = {
  langgraph: "LangGraph",
  autogen: "AutoGen (thử nghiệm)",
  crewai: "CrewAI",
  smolagents: "smolagents",
};

export default function FrameworkAgentsPanel({ records }: { records: any[] }) {
  const [agentId, setAgentId] = useState<FrameworkAgentId>("langgraph");
  const [caseId, setCaseId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Chọn một tác nhân và hồ sơ được phân quyền. Tác nhân chỉ tạo phản hồi, không thể ghi dữ liệu hoặc sử dụng công cụ hệ thống." },
  ]);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""))),
    [records],
  );

  useEffect(() => {
    let active = true;
    fetchApi("/api/ai/framework-agents/status")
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

  const handleSend = async () => {
    const userPrompt = prompt.trim();
    if (!userPrompt || !caseId || isLoading) return;
    setError("");
    setPrompt("");
    setMessages(previous => [...previous, { role: "user", content: userPrompt }]);
    setIsLoading(true);
    try {
      const response = await fetchApi("/api/ai/framework-agents/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, caseId, prompt: userPrompt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Tác nhân AI không thể hoàn tất yêu cầu.");
      setMessages(previous => [...previous, {
        role: "assistant",
        content: data.text || "Không có phản hồi.",
        sources: Array.isArray(data.sources) ? data.sources : [],
      }]);
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : "Tác nhân AI không thể hoàn tất yêu cầu.";
      setError(message);
      setMessages(previous => [...previous, { role: "assistant", content: `⚠️ ${message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-slate-50">
      <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white p-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Bot size={16} className="text-[var(--color-primary)]" />
          Framework Agents
        </div>
        <p className="text-[10px] text-slate-500">
          {isAvailable === false ? "Runtime chưa sẵn sàng hoặc không an toàn." : "Thử nghiệm nội bộ; không có quyền ghi dữ liệu hoặc gọi công cụ."}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-medium text-slate-500">
            Tác nhân
            <select
              value={agentId}
              onChange={event => setAgentId(event.target.value as FrameworkAgentId)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
            >
              {FRAMEWORK_AGENT_IDS.map(id => <option key={id} value={id}>{AGENT_LABELS[id]}</option>)}
            </select>
          </label>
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
        </div>
      </div>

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
            </div>
          </div>
        ))}
        {isLoading && <div className="animate-pulse text-xs text-slate-500">Tác nhân đang xử lý...</div>}
      </div>

      <div className="shrink-0 space-y-2 border-t border-slate-200 bg-white p-3">
        {error && <p className="text-[11px] text-red-700">{error}</p>}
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
            disabled={!prompt.trim() || !caseId || isLoading || isAvailable === false}
            className="rounded-lg bg-[var(--color-primary)] p-2.5 text-white hover:opacity-90 disabled:opacity-40"
            title="Gửi yêu cầu"
          >
            <Send size={15} />
          </button>
        </div>
        <p className="text-center text-[10px] text-slate-400">Phản hồi chỉ là bản nháp hỗ trợ nội bộ và cần luật sư rà soát.</p>
      </div>
    </div>
  );
}
