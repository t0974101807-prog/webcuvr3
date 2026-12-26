import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  History,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Download,
} from "lucide-react";
import { fetchApi } from "../utils/api";
import { summarizeReleaseNotes } from "../modules/system/releaseManagement";

interface ReleaseEntry {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
  draft: boolean;
  prerelease: boolean;
}

interface ReleaseResponse {
  currentVersion: string;
  latestRelease: ReleaseEntry | null;
  updateAvailable: boolean;
  releases: ReleaseEntry[];
  releasesUrl: string;
  deploymentWorkflowUrl: string;
}

type FeatureRequestStatus = "proposed" | "accepted" | "in_progress" | "shipped" | "declined";
type FeatureRequestPriority = "low" | "normal" | "high" | "urgent";

interface FeatureRequest {
  id: string;
  title: string;
  description: string;
  priority: FeatureRequestPriority;
  status: FeatureRequestStatus;
  plannedVersion: string;
  reviewNote: string;
  createdByName: string;
  createdAt: string;
  updatedByName: string;
  updatedAt: string;
}

interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
  title: string;
}

const statusLabels: Record<FeatureRequestStatus, string> = {
  proposed: "Đề xuất",
  accepted: "Đã duyệt",
  in_progress: "Đang thực hiện",
  shipped: "Đã phát hành",
  declined: "Không thực hiện",
};

const priorityLabels: Record<FeatureRequestPriority, string> = {
  low: "Thấp",
  normal: "Thông thường",
  high: "Cao",
  urgent: "Khẩn cấp",
};

const selectClassName = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";
const inputClassName = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800";

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetchApi(url, options);
  const payload = await response.json();
  if (!response.ok || payload?.success !== true) {
    throw new Error(payload?.error || `Yêu cầu thất bại (HTTP ${response.status}).`);
  }
  return payload as T;
}

export default function AdminReleaseManager() {
  const [data, setData] = useState<ReleaseResponse | null>(null);
  const [requests, setRequests] = useState<FeatureRequest[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [releaseError, setReleaseError] = useState("");
  const [featureError, setFeatureError] = useState("");
  const [workflowError, setWorkflowError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingTag, setEditingTag] = useState("");
  const [tagName, setTagName] = useState("");
  const [releaseName, setReleaseName] = useState("");
  const [releaseBody, setReleaseBody] = useState("");
  const [draft, setDraft] = useState(true);
  const [prerelease, setPrerelease] = useState(false);
  const [featureTitle, setFeatureTitle] = useState("");
  const [featureDescription, setFeatureDescription] = useState("");
  const [featurePriority, setFeaturePriority] = useState<FeatureRequestPriority>("normal");
  const [environment, setEnvironment] = useState<"staging" | "production">("staging");
  const [imageDigest, setImageDigest] = useState("");

  const loadReleases = useCallback(async () => {
    setReleaseError("");
    try {
      const payload = await requestJson<ReleaseResponse & { success: true }>("/api/system/releases");
      setData(payload);
    } catch (error) {
      setReleaseError(error instanceof Error ? error.message : "Không thể tải lịch sử phiên bản.");
    }
  }, []);

  const loadFeatureRequests = useCallback(async () => {
    setFeatureError("");
    try {
      const payload = await requestJson<{ requests: FeatureRequest[] }>("/api/system/feature-requests");
      setRequests(payload.requests);
    } catch (error) {
      setFeatureError(error instanceof Error ? error.message : "Không thể tải yêu cầu tính năng.");
    }
  }, []);

  const loadWorkflowRuns = useCallback(async () => {
    setWorkflowError("");
    try {
      const payload = await requestJson<{ runs: WorkflowRun[] }>("/api/system/releases/workflow-runs");
      setRuns(payload.runs);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : "Không thể tải trạng thái workflow.");
    }
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    await Promise.all([loadReleases(), loadFeatureRequests(), loadWorkflowRuns()]);
    setLoading(false);
  }, [loadFeatureRequests, loadReleases, loadWorkflowRuns]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const clearReleaseForm = () => {
    setEditingTag("");
    setTagName("");
    setReleaseName("");
    setReleaseBody("");
    setDraft(true);
    setPrerelease(false);
  };

  const editRelease = (release: ReleaseEntry) => {
    setEditingTag(release.tagName);
    setTagName(release.tagName);
    setReleaseName(release.name);
    setReleaseBody(release.body);
    setDraft(release.draft);
    setPrerelease(release.prerelease);
    document.getElementById("release-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const saveRelease = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setReleaseError("");
    setNotice("");
    try {
      await requestJson(editingTag
        ? `/api/system/releases/${encodeURIComponent(editingTag)}`
        : "/api/system/releases", {
        method: editingTag ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tagName, name: releaseName, body: releaseBody, draft, prerelease }),
      });
      setNotice(editingTag ? "Đã cập nhật bản phát hành trên GitHub." : "Đã tạo bản phát hành trên GitHub.");
      clearReleaseForm();
      await loadReleases();
    } catch (error) {
      setReleaseError(error instanceof Error ? error.message : "Không thể lưu bản phát hành.");
    } finally {
      setBusy(false);
    }
  };

  const createFeatureRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFeatureError("");
    setNotice("");
    try {
      await requestJson("/api/system/feature-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: featureTitle, description: featureDescription, priority: featurePriority }),
      });
      setFeatureTitle("");
      setFeatureDescription("");
      setFeaturePriority("normal");
      setNotice("Đã thêm đề xuất tính năng.");
      await loadFeatureRequests();
    } catch (error) {
      setFeatureError(error instanceof Error ? error.message : "Không thể lưu đề xuất tính năng.");
    } finally {
      setBusy(false);
    }
  };

  const updateFeatureRequest = async (request: FeatureRequest, form: HTMLFormElement) => {
    const formData = new FormData(form);
    setBusy(true);
    setFeatureError("");
    setNotice("");
    try {
      await requestJson(`/api/system/feature-requests/${encodeURIComponent(request.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: formData.get("status"),
          plannedVersion: formData.get("plannedVersion"),
          reviewNote: formData.get("reviewNote"),
        }),
      });
      setNotice("Đã cập nhật trạng thái đề xuất.");
      await loadFeatureRequests();
    } catch (error) {
      setFeatureError(error instanceof Error ? error.message : "Không thể cập nhật đề xuất.");
    } finally {
      setBusy(false);
    }
  };

  const dispatchDeployment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const confirmation = environment === "production"
      ? "Bạn sắp triển khai lên môi trường production. Hãy xác nhận digest đã được kiểm tra và GitHub Environment có đầy đủ phê duyệt. Tiếp tục?"
      : "Gửi yêu cầu triển khai lên staging với image digest này?";
    if (!window.confirm(confirmation)) return;

    setBusy(true);
    setWorkflowError("");
    setNotice("");
    try {
      const payload = await requestJson<{ message: string }>("/api/system/releases/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ environment, imageDigest }),
      });
      setNotice(payload.message);
      await loadWorkflowRuns();
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : "Không thể khởi chạy workflow deploy.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="admin-release-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-[#e7f2f1] p-3 text-[#01434e]"><History size={22} /></div>
          <div>
            <h2 id="admin-release-title" className="text-xl font-bold text-slate-900">Phiên bản & cập nhật</h2>
            <p className="text-sm text-slate-500">Quản lý bản phát hành, đề xuất tính năng và triển khai có phê duyệt.</p>
            <p className="mt-1 text-xs text-slate-500">Các công cụ này chỉ dành cho quản trị viên và ban giám đốc.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading || busy}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Tải lại
        </button>
      </header>

      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phiên bản đang chạy</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data?.currentVersion || "—"}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bản phát hành ổn định mới nhất</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data?.latestRelease?.tagName || "Chưa có release"}</p>
          {data?.updateAvailable && <p className="mt-1 text-sm font-semibold text-[var(--color-primary)]">Có phiên bản mới hơn.</p>}
        </div>
      </div>

      {releaseError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>{releaseError}</p>
          {data?.releasesUrl && <a className="mt-2 inline-flex items-center gap-1 font-semibold underline" href={data.releasesUrl} target="_blank" rel="noreferrer">Mở GitHub Releases <ExternalLink size={14} /></a>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <form id="release-editor" onSubmit={(event) => void saveRelease(event)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="font-bold text-slate-900">{editingTag ? `Sửa release ${editingTag}` : "Tạo bản phát hành"}</h3>
            <p className="mt-1 text-sm text-slate-600">Bản mới được gắn với nhánh main; tag phải theo định dạng phiên bản, ví dụ v1.2.0.</p>
          </div>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            Tag phiên bản
            <input required maxLength={100} value={tagName} disabled={Boolean(editingTag)} onChange={(event) => setTagName(event.target.value)} placeholder="v1.2.0" className={inputClassName} />
          </label>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            Tên bản phát hành
            <input required maxLength={200} value={releaseName} onChange={(event) => setReleaseName(event.target.value)} className={inputClassName} />
          </label>
          <label className="block space-y-1 text-sm font-semibold text-slate-700">
            Mô tả thay đổi ngắn gọn
            <textarea required={!draft} maxLength={20000} rows={5} value={releaseBody} onChange={(event) => setReleaseBody(event.target.value)} placeholder="Nêu thay đổi nổi bật trong 1–3 dòng; có thể bổ sung chi tiết bên dưới." className={inputClassName} />
          </label>
          <div className="flex flex-wrap gap-5 text-sm text-slate-700">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={draft} onChange={(event) => setDraft(event.target.checked)} /> Bản nháp</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={prerelease} onChange={(event) => setPrerelease(event.target.checked)} /> Bản thử nghiệm</label>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
              <Save size={15} /> {editingTag ? "Lưu thay đổi" : "Tạo release"}
            </button>
            {editingTag && <button type="button" onClick={clearReleaseForm} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Hủy sửa</button>}
          </div>
        </form>

        <section className="space-y-4 rounded-xl border border-[#bcd9d6] bg-[#f7fbfa] p-5" aria-labelledby="deploy-title">
          <div>
            <h3 id="deploy-title" className="flex items-center gap-2 font-bold text-slate-900"><Rocket size={18} /> Triển khai phiên bản</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">Chỉ gửi yêu cầu đến GitHub Actions. Lệnh deploy chạy trong workflow được bảo vệ; ứng dụng không chạy lệnh hệ thống trực tiếp.</p>
          </div>
          <form onSubmit={(event) => void dispatchDeployment(event)} className="space-y-3">
            <label className="block space-y-1 text-sm font-semibold text-slate-700">
              Môi trường
              <select value={environment} onChange={(event) => setEnvironment(event.target.value as "staging" | "production")} className={selectClassName}>
                <option value="staging">Staging</option>
                <option value="production">Production (cần phê duyệt)</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm font-semibold text-slate-700">
              Image digest (SHA-256)
              <input required pattern="sha256:[0-9a-f]{64}" value={imageDigest} onChange={(event) => setImageDigest(event.target.value)} placeholder={`sha256:${"a".repeat(64)}`} className={inputClassName} />
            </label>
            <button type="submit" disabled={busy} className="rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">Gửi yêu cầu triển khai</button>
          </form>
          {workflowError && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{workflowError}</p>}
          {data?.deploymentWorkflowUrl && <a href={data.deploymentWorkflowUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)] underline">Mở GitHub Actions <ExternalLink size={14} /></a>}
          <div>
            <h4 className="mb-2 text-sm font-bold text-slate-800">Các lần chạy gần đây</h4>
            {runs.length === 0
              ? <p className="text-sm text-slate-600">{loading ? "Đang tải trạng thái…" : "Chưa có dữ liệu workflow."}</p>
              : <ul className="space-y-2">
                {runs.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9e5e3] bg-white p-3 text-sm">
                    <span><strong>{run.title}</strong><span className="ml-2 text-slate-600">{run.status}{run.conclusion ? ` · ${run.conclusion}` : ""}</span><span className="block text-xs text-slate-500">{new Date(run.createdAt).toLocaleString()}</span></span>
                    <a href={run.htmlUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline">Chi tiết <ExternalLink size={13} /></a>
                  </li>
                ))}
              </ul>}
            <p className="mt-2 text-xs text-slate-600">Dispatch thành công không đồng nghĩa đã cập nhật xong. Chỉ xác nhận hoàn tất khi workflow và kiểm tra health/TLS đều thành công.</p>
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <div>
          <h3 className="font-bold text-slate-900">Đề xuất tính năng</h3>
          <p className="text-sm text-slate-600">Ghi nhận yêu cầu, đánh giá mức ưu tiên, trạng thái và phiên bản dự kiến.</p>
        </div>
        {featureError && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{featureError}</p>}
        <form onSubmit={(event) => void createFeatureRequest(event)} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            Tên tính năng
            <input required maxLength={160} value={featureTitle} onChange={(event) => setFeatureTitle(event.target.value)} className={inputClassName} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700">
            Mức ưu tiên
            <select value={featurePriority} onChange={(event) => setFeaturePriority(event.target.value as FeatureRequestPriority)} className={`${selectClassName} block`}>
              {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold text-slate-700 md:col-span-2">
            Mô tả
            <textarea required maxLength={5000} rows={3} value={featureDescription} onChange={(event) => setFeatureDescription(event.target.value)} className={inputClassName} />
          </label>
          <div><button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50"><Plus size={16} /> Thêm đề xuất</button></div>
        </form>

        {requests.length === 0
          ? <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">{loading ? "Đang tải đề xuất…" : "Chưa có đề xuất tính năng."}</p>
          : <div className="space-y-3">
            {requests.map((request) => (
              <article key={request.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h4 className="font-bold text-slate-900">{request.title}</h4><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{request.description}</p></div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{priorityLabels[request.priority]}</span>
                </div>
                <p className="text-xs text-slate-500">Tạo bởi {request.createdByName} · {new Date(request.createdAt).toLocaleString()}</p>
                <form onSubmit={(event) => { event.preventDefault(); void updateFeatureRequest(request, event.currentTarget); }} className="grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-3">
                  <label className="space-y-1 text-xs font-semibold text-slate-600">Trạng thái
                    <select name="status" defaultValue={request.status} className={`${selectClassName} block w-full`}>
                      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-600">Phiên bản dự kiến
                    <input name="plannedVersion" defaultValue={request.plannedVersion} maxLength={40} placeholder="v1.2.0" className={inputClassName} />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-600 md:col-span-3">Ghi chú đánh giá
                    <textarea name="reviewNote" defaultValue={request.reviewNote} maxLength={1000} rows={2} className={inputClassName} />
                  </label>
                  <div className="md:col-span-3">
                    <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Save size={14} /> Lưu đánh giá</button>
                    {request.updatedByName && <span className="ml-3 text-xs text-slate-500">Cập nhật bởi {request.updatedByName} · {new Date(request.updatedAt).toLocaleString()}</span>}
                  </div>
                </form>
              </article>
            ))}
          </div>}
      </section>

      <section>
        <h3 className="mb-3 font-bold text-slate-900">Lịch sử bản phát hành</h3>
        {data?.releases.length ? (
          <div className="space-y-3">
            {data.releases.map((release) => (
              <article key={release.tagName} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-bold text-slate-900">{release.name || release.tagName}</h4>
                  <span className="text-sm font-semibold text-[var(--color-primary)]">{release.tagName}{release.draft ? " · bản nháp" : ""}{release.prerelease ? " · thử nghiệm" : ""}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{release.publishedAt ? new Date(release.publishedAt).toLocaleString() : "Chưa có ngày phát hành"}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {summarizeReleaseNotes(release.body) || "Chưa có mô tả thay đổi."}
                </p>
                {release.body && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-600">Xem ghi chú chi tiết</summary>
                    <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700">{release.body}</pre>
                  </details>
                )}
                <div className="mt-3 flex flex-wrap gap-4">
                  <a href={release.htmlUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)] hover:underline">
                    <Download size={14} /> Tải bản {release.tagName}
                  </a>
                  <a href={release.htmlUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)] hover:underline">Xem trên GitHub <ExternalLink size={14} /></a>
                  <button type="button" onClick={() => editRelease(release)} className="text-sm font-semibold text-slate-700 hover:underline">Sửa release</button>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">{loading ? "Đang tải thông tin phát hành…" : "Kho GitHub chưa có release."}</p>}
      </section>
    </section>
  );
}
