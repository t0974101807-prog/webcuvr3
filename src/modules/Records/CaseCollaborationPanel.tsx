import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FileText, MessageSquare, Send, Users } from "lucide-react";
import { fetchApi } from "../../utils/api";

type FeedbackItem = {
  id: string;
  authorName: string;
  content: string;
  createdAt: string;
  isUsed: number | boolean;
  usedAt?: string | null;
  usedByName?: string | null;
  rewardAmount: number;
  rewardedAt?: string | null;
  rewardedByName?: string | null;
};

type CollaborationData = {
  isOpen: boolean;
  isPrimary: boolean;
  isCompleted: boolean;
  canSubmit: boolean;
  portal?: { openedByName?: string; openedAt?: string; updatedAt?: string };
  progress: { percent: number; completedCount: number; totalCount: number };
  feedback: FeedbackItem[];
  files: Array<{ id: string; filename: string }>;
};

type Props = {
  record: any;
  language: string;
};

async function requestJson(path: string, method = "GET", body?: unknown) {
  const response = await fetchApi(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error || "Không thể hoàn tất thao tác góp ý.");
  return payload;
}

export default function CaseCollaborationPanel({ record, language }: Props) {
  const caseId = String(record?.id || "");
  const [data, setData] = useState<CollaborationData | null>(null);
  const [content, setContent] = useState("");
  const [rewardAmounts, setRewardAmounts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!caseId) return;
    setLoading(true);
    setError("");
    try {
      const result = await requestJson(`/api/cases/${encodeURIComponent(caseId)}/collaboration`);
      setData(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải cổng góp ý.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const changePortal = async () => {
    if (!data) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/cases/${encodeURIComponent(caseId)}/collaboration`, "PUT", { isOpen: !data.isOpen });
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Không thể cập nhật cổng góp ý.");
    } finally {
      setBusy(false);
    }
  };

  const submitFeedback = async (event: FormEvent) => {
    event.preventDefault();
    if (!content.trim()) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/cases/${encodeURIComponent(caseId)}/feedback`, "POST", { content });
      setContent("");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Không thể gửi góp ý.");
    } finally {
      setBusy(false);
    }
  };

  const reviewFeedback = async (item: FeedbackItem) => {
    const isUsed = !Boolean(item.isUsed);
    const enteredAmount = rewardAmounts[item.id] ?? String(item.rewardAmount || 0);
    const rewardAmount = Number(enteredAmount);
    if (!Number.isSafeInteger(rewardAmount) || rewardAmount < 0) {
      setError("Khoản thưởng phải là số nguyên không âm.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestJson(
        `/api/cases/${encodeURIComponent(caseId)}/feedback/${encodeURIComponent(item.id)}`,
        "PATCH",
        { isUsed, rewardAmount: isUsed && data?.isCompleted ? rewardAmount : 0 },
      );
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Không thể cập nhật ghi nhận góp ý.");
    } finally {
      setBusy(false);
    }
  };

  const saveReward = async (item: FeedbackItem) => {
    const rewardAmount = Number(rewardAmounts[item.id] ?? item.rewardAmount ?? 0);
    if (!Number.isSafeInteger(rewardAmount) || rewardAmount < 0) {
      setError("Khoản thưởng phải là số nguyên không âm.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestJson(
        `/api/cases/${encodeURIComponent(caseId)}/feedback/${encodeURIComponent(item.id)}`,
        "PATCH",
        { isUsed: true, rewardAmount },
      );
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Không thể lưu khoản thưởng.");
    } finally {
      setBusy(false);
    }
  };

  const isVietnamese = language === "vi";

  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm" aria-labelledby="case-collaboration-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 id="case-collaboration-title" className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-800">
            <Users size={17} className="text-indigo-700" />
            {isVietnamese ? "Cổng góp ý nội bộ" : "Internal case feedback"}
          </h4>
          <p className="mt-1 text-xs text-slate-600">
            {isVietnamese
              ? "Khi mở cổng, nhân sự nội bộ có thể xem hồ sơ, tiến độ, tài liệu và gửi góp ý."
              : "When open, internal staff can view the case, progress, documents, and submit feedback."}
          </p>
        </div>
        {data?.isPrimary && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void changePortal()}
            className={`rounded-lg px-3 py-2 text-xs font-bold text-white disabled:opacity-50 ${data.isOpen ? "bg-slate-600 hover:bg-slate-700" : "bg-indigo-700 hover:bg-indigo-800"}`}
          >
            {data.isOpen
              ? (isVietnamese ? "Đóng cổng góp ý" : "Close feedback portal")
              : (isVietnamese ? "Mở cổng cho nhân sự" : "Open to staff")}
          </button>
        )}
      </header>

      {error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {loading && <p className="mt-4 text-sm text-slate-500">{isVietnamese ? "Đang tải…" : "Loading…"}</p>}
      {!loading && data && (
        <>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className={`rounded-full px-3 py-1 font-semibold ${data.isOpen ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
              {data.isOpen ? (isVietnamese ? "Đang mở · chỉ nội bộ" : "Open · internal only") : (isVietnamese ? "Đang đóng" : "Closed")}
            </span>
            <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-800">
              {data.progress.percent}% · {data.progress.completedCount}/{data.progress.totalCount} {isVietnamese ? "bước" : "steps"}
            </span>
            {data.isCompleted && <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">{isVietnamese ? "Hồ sơ đã hoàn thành" : "Case completed"}</span>}
          </div>
          {data.isOpen && data.portal?.openedAt && (
            <p className="mt-2 text-xs text-slate-500">
              {isVietnamese ? "Mở bởi" : "Opened by"} {data.portal.openedByName || (isVietnamese ? "Luật sư phụ trách" : "Primary lawyer")}
              {" · "}{new Date(data.portal.openedAt).toLocaleString(isVietnamese ? "vi-VN" : undefined)}
            </p>
          )}

          {data.isOpen && (
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <h5 className="flex items-center gap-2 text-xs font-bold uppercase text-slate-700">
                <FileText size={14} /> {isVietnamese ? `Tài liệu hồ sơ (${data.files.length})` : `Case documents (${data.files.length})`}
              </h5>
              {data.files.length > 0 ? (
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {data.files.map(file => (
                    <li key={file.id}>
                      <a
                        href={`/api/files/download/${encodeURIComponent(file.id)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-indigo-800 hover:bg-indigo-50"
                      >
                        <FileText size={14} className="shrink-0" />
                        <span className="truncate">{file.filename}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-xs text-slate-500">{isVietnamese ? "Chưa có tài liệu được tải lên hồ sơ." : "No uploaded case documents."}</p>}
            </div>
          )}

          {data.canSubmit && (
            <form onSubmit={submitFeedback} className="mt-4 space-y-2">
              <label htmlFor={`case-feedback-${caseId}`} className="flex items-center gap-2 text-xs font-bold uppercase text-slate-700">
                <MessageSquare size={14} /> {isVietnamese ? "Gửi góp ý" : "Submit feedback"}
              </label>
              <textarea
                id={`case-feedback-${caseId}`}
                value={content}
                onChange={event => setContent(event.target.value)}
                maxLength={20_000}
                required
                rows={4}
                placeholder={isVietnamese ? "Nhập ý kiến chuyên môn hoặc đề xuất hỗ trợ…" : "Share a legal insight or support proposal…"}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end">
                <button type="submit" disabled={busy || !content.trim()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  <Send size={14} /> {isVietnamese ? "Gửi góp ý" : "Send feedback"}
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 space-y-3">
            <h5 className="text-xs font-bold uppercase text-slate-700">
              {isVietnamese ? `Góp ý đã ghi nhận (${data.feedback.length})` : `Recorded feedback (${data.feedback.length})`}
            </h5>
            {data.feedback.map(item => (
              <article key={item.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <strong className="text-slate-800">{item.authorName}</strong>
                  <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString(isVietnamese ? "vi-VN" : undefined)}</time>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.content}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.isUsed ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                    {item.isUsed
                      ? `${isVietnamese ? "Đã sử dụng" : "Used"}${item.usedByName ? ` · ${item.usedByName}` : ""}${item.usedAt ? ` · ${new Date(item.usedAt).toLocaleString(isVietnamese ? "vi-VN" : undefined)}` : ""}`
                      : (isVietnamese ? "Chưa ghi nhận sử dụng" : "Not marked as used")}
                  </span>
                  {Number(item.rewardAmount) > 0 && (
                    <span className="text-xs font-semibold text-amber-800">
                      {isVietnamese ? "Thưởng thủ công:" : "Manual reward:"} {Number(item.rewardAmount).toLocaleString(isVietnamese ? "vi-VN" : undefined)} ₫
                      {item.rewardedByName ? ` · ${item.rewardedByName}` : ""}
                      {item.rewardedAt ? ` · ${new Date(item.rewardedAt).toLocaleString(isVietnamese ? "vi-VN" : undefined)}` : ""}
                    </span>
                  )}
                  {data.isPrimary && (
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      {data.isCompleted && (
                        <>
                          <input
                            type="number"
                            min="0"
                            max="1000000000"
                            step="1000"
                            aria-label={isVietnamese ? `Khoản thưởng góp ý của ${item.authorName}` : `Reward for ${item.authorName}`}
                            value={rewardAmounts[item.id] ?? String(item.rewardAmount || 0)}
                            onChange={event => setRewardAmounts(current => ({ ...current, [item.id]: event.target.value }))}
                            className="w-36 rounded-md border border-slate-300 px-2 py-1 text-xs"
                            placeholder="Thưởng (VND)"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void saveReward(item)}
                            className="rounded-md border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                          >
                            {isVietnamese ? "Lưu khoản thưởng" : "Save reward"}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reviewFeedback(item)}
                        className="rounded-md border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        {item.isUsed ? (isVietnamese ? "Bỏ ghi nhận" : "Undo use") : (isVietnamese ? "Ghi nhận đã sử dụng" : "Mark as used")}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
            {!data.feedback.length && <p className="text-xs text-slate-500">{isVietnamese ? "Chưa có góp ý." : "No feedback yet."}</p>}
          </div>
        </>
      )}
    </section>
  );
}
