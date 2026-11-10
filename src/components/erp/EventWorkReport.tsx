import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle, Clock, Send } from "lucide-react";
import { fetchApi } from "../../utils/api";

type EventWorkReportProps = {
  eventId: string;
  title: string;
  reportDueAt: string | null;
  reportAvailableAt: string | null;
  canReport: boolean;
  workReport?: string | null;
  workReportSubmittedAt?: string | null;
  reportUnlockStatus?: string | null;
  reportUnlockReason?: string | null;
};

async function postJson(url: string, body: Record<string, unknown>) {
  const response = await fetchApi(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result?.error || "Không thể cập nhật báo cáo.");
  return result;
}

export default function EventWorkReport({
  eventId,
  title,
  reportDueAt,
  reportAvailableAt,
  canReport,
  workReport,
  workReportSubmittedAt,
  reportUnlockStatus,
  reportUnlockReason,
}: EventWorkReportProps) {
  const [report, setReport] = useState(workReport || "");
  const [submittedAt, setSubmittedAt] = useState(workReportSubmittedAt || "");
  const [reason, setReason] = useState("");
  const [unlockStatus, setUnlockStatus] = useState(reportUnlockStatus || "");
  const [unlockReason, setUnlockReason] = useState(reportUnlockReason || "");
  const [now, setNow] = useState(Date.now());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setReport(workReport || "");
    setSubmittedAt(workReportSubmittedAt || "");
    setUnlockStatus(reportUnlockStatus || "");
    setUnlockReason(reportUnlockReason || "");
  }, [eventId, workReport, reportUnlockStatus, reportUnlockReason]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!canReport) return null;

  const dueTime = reportDueAt ? new Date(reportDueAt).getTime() : Number.NaN;
  const availableTime = reportAvailableAt ? new Date(reportAvailableAt).getTime() : Number.NaN;
  const hasDeadline = Number.isFinite(dueTime);
  const hasAvailability = Number.isFinite(availableTime);
  const deadlineReached = !Number.isFinite(dueTime) || now >= dueTime;
  const scheduleStarted = Number.isFinite(availableTime) && now >= availableTime;
  const allowedByApproval = unlockStatus === "approved";
  const canSubmit = hasDeadline && scheduleStarted && (!deadlineReached || allowedByApproval);
  const showUnlockRequest = hasDeadline
    && scheduleStarted
    && deadlineReached
    && !allowedByApproval
    && unlockStatus !== "pending";
  const deadlineLabel = Number.isFinite(dueTime)
    ? new Date(dueTime).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "short",
      timeStyle: "short",
    })
    : "không xác định";

  const handleSaveReport = async () => {
    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      const result = await postJson(`/api/events/${encodeURIComponent(eventId)}/work-report`, { report });
      setReport(result.report);
      setSubmittedAt(result.submittedAt);
      if (result.unlockUsed) setUnlockStatus("used");
      setNotice("Đã lưu báo cáo kết quả làm việc.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể lưu báo cáo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestUnlock = async () => {
    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      await postJson(`/api/events/${encodeURIComponent(eventId)}/work-report-unlock-requests`, { reason });
      setUnlockStatus("pending");
      setUnlockReason(reason.trim());
      setNotice("Đã gửi giải trình. Chỉ có thể cập nhật báo cáo sau khi được phê duyệt.");
      setReason("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể gửi giải trình.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Báo cáo kết quả lịch làm việc">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-800">Báo cáo kết quả làm việc</h4>
          <p className="mt-1 text-xs text-slate-600">{title}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${canSubmit ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
          <Clock size={12} className="mr-1 inline" />
          Hạn: {deadlineLabel}
        </span>
      </div>

      {unlockStatus === "pending" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900" role="status">
          Đang chờ kiểm soát viên hoặc kiểm soát chất lượng xem xét giải trình.
          {unlockReason && <span className="mt-1 block">Lý do: {unlockReason}</span>}
        </p>
      )}
      {unlockStatus === "rejected" && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="status">
          Giải trình trước đó chưa được chấp thuận. Bạn có thể gửi giải trình mới.
          {unlockReason && <span className="mt-1 block">Lý do đã gửi: {unlockReason}</span>}
        </p>
      )}
      {unlockStatus === "approved" && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800" role="status">
          Giải trình đã được chấp thuận. Bạn được phép cập nhật một báo cáo cho lịch này.
        </p>
      )}
      {unlockStatus === "used" && (
        <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600" role="status">
          Quyền cập nhật sau phê duyệt đã được sử dụng cho báo cáo này.
        </p>
      )}
      {submittedAt && (
        <p className="text-[11px] text-slate-500">
          Cập nhật lần cuối: {new Date(submittedAt).toLocaleString("vi-VN")}
        </p>
      )}

      {hasDeadline && hasAvailability && !scheduleStarted && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900" role="status">
          Chỉ có thể cập nhật kết quả từ {new Date(availableTime).toLocaleString("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
            dateStyle: "short",
            timeStyle: "short",
          })}.
        </p>
      )}
      {!hasDeadline && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">
          Lịch chưa có ngày/giờ hợp lệ; không thể xác định hạn báo cáo.
        </p>
      )}

      {canSubmit ? (
        <>
          <textarea
            value={report}
            onChange={(event) => setReport(event.target.value)}
            rows={4}
            maxLength={10_000}
            placeholder="Nhập kết quả thực hiện, nội dung đã xử lý và các bước tiếp theo…"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
          />
          <button
            type="button"
            onClick={handleSaveReport}
            disabled={isSubmitting || !report.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle size={15} />
            {isSubmitting ? "Đang lưu…" : "Lưu kết quả làm việc"}
          </button>
        </>
      ) : showUnlockRequest ? (
        <>
          {report && (
            <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
              {report}
            </div>
          )}
          {unlockStatus !== "pending" && (
            <div className="space-y-2">
              <p className="flex items-center gap-1 text-xs font-semibold text-amber-800">
                <AlertCircle size={14} />
                Đã quá hạn; cần giải trình và được phê duyệt trước khi gửi báo cáo.
              </p>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                maxLength={4000}
                placeholder="Nêu rõ lý do trễ hạn (tối thiểu 10 ký tự)…"
                className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleRequestUnlock}
                disabled={isSubmitting || reason.trim().length < 10}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send size={14} />
                {isSubmitting ? "Đang gửi…" : "Gửi giải trình"}
              </button>
            </div>
          )}
        </>
      ) : report ? (
        <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
          {report}
        </div>
      ) : null}
      {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
      {notice && <p role="status" className="text-xs font-medium text-emerald-700">{notice}</p>}
    </section>
  );
}
