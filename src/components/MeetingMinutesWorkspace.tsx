import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, ShieldCheck, Upload } from "lucide-react";
import { fetchApi } from "../utils/api";

interface CaseRecord {
  id: string;
  systemId?: string;
  title?: string;
  caseName?: string;
  name?: string;
  code?: string;
}

interface MeetingMinute {
  id: string;
  title: string;
  sourceFilename: string;
  createdAt: string;
  createdBy: string;
}

interface MeetingMinuteDetail extends MeetingMinute {
  content: string;
}

interface MinutesPage {
  data: MeetingMinute[];
  pagination: {
    limit: number;
    offset: number;
    totalItems: number;
    hasNextPage: boolean;
  };
  permissions: {
    canImport: boolean;
  };
}

const PAGE_SIZE = 20;
const MAX_FILE_BYTES = 1024 * 1024;
const MEETILY_RELEASES_URL = "https://github.com/Zackriya-Solutions/meeting-minutes/releases/latest";

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    throw new Error("Máy chủ trả về dữ liệu không hợp lệ.");
  }
}

function getErrorMessage(payload: any, fallback: string): string {
  if (typeof payload?.error === "string") return payload.error;
  if (typeof payload?.error?.message === "string") return payload.error.message;
  return fallback;
}

export default function MeetingMinutesWorkspace() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [caseLoadError, setCaseLoadError] = useState("");
  const [minutesPage, setMinutesPage] = useState<MinutesPage | null>(null);
  const [minutesOffset, setMinutesOffset] = useState(0);
  const [minutesLoading, setMinutesLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedMinute, setSelectedMinute] = useState<MeetingMinuteDetail | null>(null);
  const [title, setTitle] = useState("");
  const [sourceFilename, setSourceFilename] = useState("");
  const [content, setContent] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const loadCases = async () => {
      setCaseLoadError("");
      try {
        const response = await fetchApi("/api/erp-records/all");
        const payload = await readJson(response);
        if (!response.ok || !Array.isArray(payload?.data)) {
          throw new Error(getErrorMessage(payload, "Không thể tải danh sách hồ sơ được phép truy cập."));
        }
        if (cancelled) return;
        const accessibleCases = payload.data.filter(
          (record: CaseRecord) => typeof record?.id === "string" && record.id.trim().length > 0,
        );
        setCases(accessibleCases);
        setSelectedCaseId((current) => current || accessibleCases[0]?.id || "");
      } catch (error) {
        if (!cancelled) {
          setCaseLoadError(error instanceof Error ? error.message : "Không thể tải danh sách hồ sơ.");
        }
      }
    };
    void loadCases();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedCaseId) {
      setMinutesPage(null);
      setSelectedMinute(null);
      return;
    }
    let cancelled = false;
    const loadMinutes = async () => {
      setMinutesLoading(true);
      setErrorMessage("");
      setMinutesPage(null);
      setSelectedMinute(null);
      try {
        const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(minutesOffset) });
        const response = await fetchApi(
          `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes?${query}`,
        );
        const payload = await readJson(response);
        if (!response.ok || !Array.isArray(payload?.data) || !payload?.pagination) {
          throw new Error(getErrorMessage(payload, "Không thể tải danh sách biên bản."));
        }
        if (!cancelled) setMinutesPage(payload as MinutesPage);
      } catch (error) {
        if (!cancelled) {
          setMinutesPage(null);
          setErrorMessage(error instanceof Error ? error.message : "Không thể tải danh sách biên bản.");
        }
      } finally {
        if (!cancelled) setMinutesLoading(false);
      }
    };
    void loadMinutes();
    return () => {
      cancelled = true;
    };
  }, [selectedCaseId, minutesOffset, refreshKey]);

  const handleFileSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setErrorMessage("");
    setSuccessMessage("");
    setContent("");
    setSourceFilename("");
    setTitle("");

    if (!/\.(?:txt|md)$/i.test(file.name)) {
      setErrorMessage("Chỉ nhận tệp biên bản .txt hoặc .md; không tải tệp âm thanh lên.");
      event.currentTarget.value = "";
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      setErrorMessage("Tệp phải có nội dung và không vượt quá 1 MiB.");
      event.currentTarget.value = "";
      return;
    }

    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (!text.trim() || text.includes("\u0000")) {
        throw new Error("Tệp không chứa văn bản UTF-8 hợp lệ.");
      }
      setSourceFilename(file.name);
      setTitle(file.name.replace(/\.(?:txt|md)$/i, "").slice(0, 150));
      setContent(text);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể đọc tệp văn bản UTF-8.");
      event.currentTarget.value = "";
    }
  };

  const handleImport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCaseId || !sourceFilename || !content || isSaving) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsSaving(true);
    try {
      const response = await fetchApi(
        `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, sourceFilename, content }),
        },
      );
      const payload = await readJson(response);
      if (!response.ok) throw new Error(getErrorMessage(payload, "Không thể lưu biên bản."));
      setTitle("");
      setSourceFilename("");
      setContent("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMinutesOffset(0);
      setSuccessMessage("Biên bản đã được lưu vào hồ sơ đã chọn.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể lưu biên bản.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenMinute = async (minute: MeetingMinute) => {
    if (selectedMinute?.id === minute.id) {
      setSelectedMinute(null);
      return;
    }
    setErrorMessage("");
    try {
      const response = await fetchApi(
        `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes/${encodeURIComponent(minute.id)}`,
      );
      const payload = await readJson(response);
      if (!response.ok || typeof payload?.content !== "string") {
        throw new Error(getErrorMessage(payload, "Không thể mở biên bản."));
      }
      setSelectedMinute(payload as MeetingMinuteDetail);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể mở biên bản.");
    }
  };

  const handleDownloadMinute = () => {
    if (!selectedMinute) return;
    const downloadUrl = URL.createObjectURL(
      new Blob([selectedMinute.content], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = selectedMinute.sourceFilename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
  };

  const currentPage = minutesPage
    ? Math.floor(minutesPage.pagination.offset / minutesPage.pagination.limit) + 1
    : 1;
  const totalPages = minutesPage
    ? Math.max(1, Math.ceil(minutesPage.pagination.totalItems / minutesPage.pagination.limit))
    : 1;
  const canImportMinutes = Boolean(minutesPage?.permissions.canImport);

  return (
    <section className="space-y-5" aria-labelledby="meetily-companion-title">
      <header className="flex flex-col gap-3 border-b border-[#15233d] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="meetily-companion-title" className="text-sm font-black uppercase tracking-widest text-white">
            Meetily · Biên bản họp
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Dùng Meetily Desktop riêng để ghi âm và phiên âm tại máy; hệ thống này chỉ nhận tệp văn bản,
            không truy cập micro hoặc nhận âm thanh.
          </p>
        </div>
        <a
          href={MEETILY_RELEASES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-[#35445f] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#e2b13c] hover:text-white"
        >
          Tải Meetily Desktop
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.2fr)]">
        <aside className="space-y-4 rounded-xl border border-[#15233d] bg-slate-950 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-white">Quy trình riêng tư</h3>
              <ol className="mt-2 list-inside list-decimal space-y-2 text-xs leading-5 text-slate-400">
                <li>Chạy Meetily Desktop và xử lý cuộc họp theo cấu hình của ứng dụng.</li>
                <li>Lưu hoặc xuất nội dung biên bản thành tệp .txt hoặc .md.</li>
                <li>Chọn hồ sơ được cấp quyền rồi nhập tệp văn bản vào hồ sơ đó.</li>
              </ol>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Không có phiên âm trực tiếp hay tóm tắt AI trong trình duyệt. Hãy xác nhận cấu hình mô hình
                cục bộ của Meetily trước khi xử lý nội dung mật.
              </p>
            </div>
          </div>

          {selectedCaseId && minutesPage && !canImportMinutes && (
            <p role="status" className="border-t border-[#15233d] pt-4 text-xs leading-5 text-slate-400">
              Tài khoản này chỉ được xem biên bản; cần quyền chỉnh sửa hồ sơ để nhập tệp.
            </p>
          )}
          <form onSubmit={handleImport} className="space-y-3 border-t border-[#15233d] pt-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Upload size={15} aria-hidden="true" />
              Nhập biên bản vào hồ sơ
            </h3>
            <div>
              <label htmlFor="meeting-minutes-case" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Hồ sơ vụ việc
              </label>
              <select
                id="meeting-minutes-case"
                value={selectedCaseId}
                onChange={(event) => {
                  setSelectedCaseId(event.currentTarget.value);
                  setMinutesOffset(0);
                  setSuccessMessage("");
                }}
                disabled={cases.length === 0}
                className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e2b13c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {cases.length === 0 && <option value="">Không có hồ sơ được phép truy cập</option>}
                {cases.map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.title || record.caseName || record.name || "Hồ sơ vụ việc"}
                    {" · "}
                    {record.code || record.systemId || record.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-minutes-file" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Tệp biên bản (.txt, .md; tối đa 1 MiB)
              </label>
              <input
                ref={fileInputRef}
                id="meeting-minutes-file"
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={handleFileSelection}
                disabled={!canImportMinutes || isSaving}
                className="block w-full cursor-pointer rounded-lg border border-[#35445f] bg-[#0a1224] text-xs text-slate-300 file:mr-3 file:border-0 file:bg-slate-800 file:px-3 file:py-2.5 file:font-semibold file:text-slate-100 hover:file:bg-slate-700"
              />
            </div>

            {sourceFilename && (
              <>
                <div>
                  <label htmlFor="meeting-minutes-title" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Tên biên bản
                  </label>
                  <input
                    id="meeting-minutes-title"
                    value={title}
                    maxLength={150}
                    onChange={(event) => setTitle(event.currentTarget.value)}
                    required
                    className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e2b13c]"
                  />
                </div>
                <p className="break-all text-xs text-slate-500">Tệp đã chọn: {sourceFilename}</p>
                <button
                  type="submit"
                  disabled={!canImportMinutes || isSaving || !selectedCaseId || !title.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#e2b13c] px-3 py-2.5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload size={14} aria-hidden="true" />
                  {isSaving ? "ĐANG LƯU..." : "LƯU VÀO HỒ SƠ"}
                </button>
              </>
            )}
            <p className="text-[11px] leading-5 text-slate-500">
              Chỉ khi bấm “Lưu”, nội dung tệp văn bản mới được gửi qua hệ thống để gắn vào hồ sơ; không tải âm thanh.
            </p>
          </form>
        </aside>

        <div className="min-w-0 space-y-4 rounded-xl border border-[#15233d] bg-slate-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <FileText size={16} className="text-[#e2b13c]" aria-hidden="true" />
                Biên bản đã lưu
              </h3>
              <p className="mt-1 text-xs text-slate-500">Nội dung chỉ tải khi mở biên bản và được hiển thị dưới dạng văn bản thuần.</p>
            </div>
            {minutesPage && (
              <span className="text-xs text-slate-400">
                {minutesPage.pagination.totalItems} biên bản
              </span>
            )}
          </div>

          {caseLoadError && <p role="alert" className="rounded-lg border border-rose-900/70 bg-rose-950/30 p-3 text-xs text-rose-200">{caseLoadError}</p>}
          {errorMessage && <p role="alert" className="rounded-lg border border-rose-900/70 bg-rose-950/30 p-3 text-xs text-rose-200">{errorMessage}</p>}
          {successMessage && <p role="status" className="rounded-lg border border-emerald-900/70 bg-emerald-950/30 p-3 text-xs text-emerald-200">{successMessage}</p>}

          {minutesLoading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Đang tải biên bản">
              <div className="h-14 animate-pulse rounded-lg bg-slate-900" />
              <div className="h-14 animate-pulse rounded-lg bg-slate-900" />
            </div>
          ) : !selectedCaseId ? (
            <p role="status" className="rounded-lg border border-dashed border-[#35445f] px-4 py-8 text-center text-xs leading-5 text-slate-400">
              {caseLoadError ? "Không tải được danh sách hồ sơ. Vui lòng tải lại trang." : "Tài khoản chưa được cấp quyền truy cập hồ sơ nào."}
            </p>
          ) : minutesPage?.data.length ? (
            <>
              <ul className="space-y-2">
                {minutesPage.data.map((minute) => (
                  <li key={minute.id} className="rounded-lg border border-[#24334c] bg-[#0a1224]">
                    <button
                      type="button"
                      onClick={() => void handleOpenMinute(minute)}
                      aria-expanded={selectedMinute?.id === minute.id}
                      className="flex w-full flex-col gap-2 p-3 text-left sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-100">{minute.title}</span>
                        <span className="mt-1 block break-all text-xs text-slate-500">
                          {minute.sourceFilename} · {minute.createdBy} · {new Date(minute.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-[#e2b13c]">
                        {selectedMinute?.id === minute.id ? "Đóng nội dung" : "Xem nội dung"}
                      </span>
                    </button>
                    {selectedMinute?.id === minute.id && (
                      <div className="border-t border-[#24334c] p-3">
                        <div className="mb-2 flex justify-end">
                          <button
                            type="button"
                            onClick={handleDownloadMinute}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                          >
                            <Download size={13} aria-hidden="true" />
                            Tải xuống
                          </button>
                        </div>
                        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-950 p-3 text-xs leading-5 text-slate-300">
                          {selectedMinute.content}
                        </pre>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {totalPages > 1 && (
                <nav aria-label="Phân trang biên bản" className="flex items-center justify-between border-t border-[#15233d] pt-3">
                  <button
                    type="button"
                    disabled={minutesOffset === 0 || minutesLoading}
                    onClick={() => setMinutesOffset((offset) => Math.max(0, offset - PAGE_SIZE))}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    Trước
                  </button>
                  <span aria-live="polite" className="text-xs text-slate-400">Trang {currentPage}/{totalPages}</span>
                  <button
                    type="button"
                    disabled={!minutesPage.pagination.hasNextPage || minutesLoading}
                    onClick={() => setMinutesOffset((offset) => offset + PAGE_SIZE)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sau
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          ) : (
            <p role="status" className="rounded-lg border border-dashed border-[#35445f] px-4 py-8 text-center text-xs leading-5 text-slate-400">
              Chưa có biên bản cho hồ sơ này. Biên bản mới sẽ được lưu tại cơ sở dữ liệu của hệ thống.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
