import { useCallback, useEffect, useState } from "react";
import { ExternalLink, History, RefreshCw, Rocket } from "lucide-react";
import { fetchApi } from "../utils/api";

interface ReleaseEntry {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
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

export default function AdminReleaseManager() {
  const [data, setData] = useState<ReleaseResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReleases = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchApi("/api/system/releases");
      const payload = await response.json();
      if (!response.ok || payload?.success !== true) {
        throw new Error(payload?.error || `Không thể tải lịch sử phiên bản (HTTP ${response.status}).`);
      }
      setData(payload as ReleaseResponse);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải lịch sử phiên bản.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  return (
    <section className="space-y-6" aria-labelledby="admin-release-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><History size={22} /></div>
          <div>
            <h2 id="admin-release-title" className="text-xl font-bold text-slate-900">Phiên bản & cập nhật</h2>
            <p className="text-sm text-slate-500">Lịch sử phát hành, tính năng mới và quy trình cập nhật có phê duyệt.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadReleases()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Tải lại
        </button>
      </header>

      {loading && <p role="status" className="text-sm text-slate-500">Đang tải thông tin phát hành từ GitHub…</p>}
      {error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>{error}</p>
          {data?.releasesUrl && (
            <a className="mt-2 inline-flex items-center gap-1 font-semibold underline" href={data.releasesUrl} target="_blank" rel="noreferrer">
              Mở GitHub Releases <ExternalLink size={14} />
            </a>
          )}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phiên bản đang chạy</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{data.currentVersion}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bản phát hành ổn định mới nhất</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{data.latestRelease?.tagName || "Chưa có release"}</p>
              {data.updateAvailable && <p className="mt-1 text-sm font-semibold text-indigo-700">Có phiên bản mới hơn.</p>}
            </div>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
            <h3 className="flex items-center gap-2 font-bold text-slate-900"><Rocket size={18} /> Cập nhật có bảo vệ</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Nút này chỉ mở workflow deploy của GitHub. Quản trị viên phải đăng nhập GitHub, chọn môi trường staging/production, nhập image digest đã xuất bản và đáp ứng các phê duyệt của GitHub Environment. Ứng dụng không chạy lệnh shell, không tự tải mã thực thi và không bỏ qua cổng phê duyệt.
            </p>
            <a
              href={data.deploymentWorkflowUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800"
            >
              Mở quy trình cập nhật trên GitHub <ExternalLink size={15} />
            </a>
          </div>

          <div>
            <h3 className="mb-3 font-bold text-slate-900">Lịch sử bản phát hành và tính năng</h3>
            {data.releases.length === 0 ? (
              <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">
                Kho GitHub chưa có Release công khai. Tạo Release với tag phiên bản và ghi chú tính năng để lịch sử xuất hiện tại đây.
              </p>
            ) : (
              <div className="space-y-3">
                {data.releases.map((release) => (
                  <article key={release.tagName} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="font-bold text-slate-900">{release.name || release.tagName}</h4>
                      <span className="text-sm font-semibold text-indigo-700">{release.tagName}{release.prerelease ? " · prerelease" : ""}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {release.publishedAt ? new Date(release.publishedAt).toLocaleString() : "Chưa có ngày phát hành"}
                    </p>
                    {release.body && <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700">{release.body}</pre>}
                    <a href={release.htmlUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline">
                      Xem release trên GitHub <ExternalLink size={14} />
                    </a>
                  </article>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
