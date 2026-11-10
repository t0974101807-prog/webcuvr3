import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Plus, Printer, Save } from "lucide-react";
import DateInput from "./DateInput";
import { fetchApi } from "../utils/api";
import type {
  CompanyCultureData,
  CompanyCultureRevision,
  CulturePolicyStatus,
} from "../utils/companyCulture";

const policyStatuses: { value: CulturePolicyStatus; label: string }[] = [
  { value: "draft", label: "Dự thảo" },
  { value: "review", label: "Chờ rà soát" },
  { value: "approved", label: "Đã phê duyệt" },
  { value: "effective", label: "Đang có hiệu lực" },
];

const canAdvanceToStatus = (current: CulturePolicyStatus, next: CulturePolicyStatus) => {
  const statuses = policyStatuses.map(status => status.value);
  return statuses.indexOf(next) <= statuses.indexOf(current) + 1;
};

export default function CompanyCultureManager() {
  const [culture, setCulture] = useState<CompanyCultureData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedFormCode, setSelectedFormCode] = useState("BM-01");
  const [changeReason, setChangeReason] = useState("");
  const [history, setHistory] = useState<CompanyCultureRevision[]>([]);
  const [newSectionId, setNewSectionId] = useState("");
  const newSectionRef = useRef<HTMLDetailsElement | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    fetchApi("/api/system/company-culture/manage")
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || "Không thể tải bộ văn hóa doanh nghiệp.");
        }
        if (active) {
          setCulture(result.data as CompanyCultureData);
          setHistory(Array.isArray(result.history) ? result.history as CompanyCultureRevision[] : []);
        }
      })
      .catch(loadError => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Không thể tải bộ văn hóa doanh nghiệp.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (newSectionId && newSectionRef.current) newSectionRef.current.open = true;
  }, [newSectionId]);

  const updateCulture = (update: (current: CompanyCultureData) => CompanyCultureData) => {
    setCulture(current => current ? update(current) : current);
    setError("");
    setSuccess("");
  };

  const addCompanyHistory = () => {
    if (!culture || culture.sections.length >= 30) return;

    const createdAt = Date.now();
    let newId = `company-history-${createdAt}`;
    let idSuffix = 1;
    while (culture.sections.some(section => section.id === newId)) {
      newId = `company-history-${createdAt}-${idSuffix++}`;
    }

    const baseSlug = "lich-su-hinh-thanh-va-phat-trien";
    let newSlug = baseSlug;
    let slugSuffix = 2;
    while (culture.sections.some(section => section.slug === newSlug)) {
      newSlug = `${baseSlug}-${slugSuffix++}`;
    }

    setNewSectionId(newId);
    updateCulture(current => ({
      ...current,
      sections: [...current.sections, {
        id: newId,
        slug: newSlug,
        title: "Lịch sử hình thành và phát triển",
        summary: "Bổ sung khái quát quá trình hình thành và phát triển của công ty.",
        content: "Cập nhật các mốc thời gian, sự kiện và dấu ấn phát triển đã được công ty xác nhận.",
        highlight: "",
        published: false,
        order: Math.min(999, Math.max(0, ...current.sections.map(section => section.order)) + 1),
      }],
    }));
  };

  const saveCulture = async () => {
    if (!culture) return;
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetchApi("/api/system/company-culture/manage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...culture, changeReason }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Không thể lưu bộ văn hóa doanh nghiệp.");
      }
      setCulture(result.data as CompanyCultureData);
      setHistory(Array.isArray(result.history) ? result.history as CompanyCultureRevision[] : history);
      setChangeReason("");
      setSuccess("Đã lưu bộ văn hóa doanh nghiệp.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể lưu bộ văn hóa doanh nghiệp.");
    } finally {
      setIsSaving(false);
    }
  };

  const printForm = () => {
    const selectedForm = culture?.forms.find(form => form.code === selectedFormCode);
    if (!selectedForm) return;
    const previousTitle = document.title;
    document.title = `${selectedForm.code} ${selectedForm.title} - Ánh Dương Law`;
    window.addEventListener("afterprint", () => {
      document.title = previousTitle;
    }, { once: true });
    window.print();
  };

  if (isLoading) {
    return <div className="flex items-center gap-2 p-6 text-slate-600"><Loader2 className="animate-spin" size={18} /> Đang tải nội dung văn hóa...</div>;
  }

  if (!culture) {
    return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error || "Không tải được nội dung văn hóa."}</div>;
  }

  const internalDocuments = [...culture.policies, ...culture.forms];
  const statusCounts = internalDocuments.reduce<Record<CulturePolicyStatus, number>>((counts, document) => {
    counts[document.status] += 1;
    return counts;
  }, { draft: 0, review: 0, approved: 0, effective: 0 });
  const awaitingAssignment = internalDocuments.filter(document =>
    document.status === "draft" && (!document.owner || !document.reviewer),
  ).length;

  return (
    <section className="space-y-6">
      <fieldset disabled={isSaving} aria-busy={isSaving} className="contents">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-slate-900">Văn hóa doanh nghiệp</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Quản lý nội dung công khai, quy chế và biểu mẫu nội bộ. Tài liệu nội bộ chỉ hiển thị trong khu vực quản trị, không được xuất ra website hay ấn phẩm công khai.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void saveCulture()}
          disabled={isSaving}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSaving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
          {isSaving ? "Đang lưu..." : "Lưu bộ văn hóa"}
        </button>
      </div>

      {error && <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}
      {success && <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={17} />{success}</p>}

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <strong>Lưu ý trước khi ban hành:</strong> Nội dung đang là bản tham khảo. Cần rà soát thẩm quyền, pháp luật lao động, thuế, đạo đức nghề nghiệp và bảo mật trước khi phê duyệt hoặc áp dụng.
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700" aria-live="polite">
        <strong>Tiến độ tài liệu nội bộ:</strong>{" "}
        {statusCounts.draft} dự thảo · {statusCounts.review} chờ rà soát · {statusCounts.approved} đã phê duyệt · {statusCounts.effective} đang có hiệu lực.
        {awaitingAssignment > 0 && (
          <span className="mt-1 block text-amber-800">
            {awaitingAssignment} tài liệu dự thảo chưa có đủ người phụ trách và người rà soát. Cần phân công trước khi chuyển sang rà soát; trạng thái này không thay thế việc duyệt nội dung.
          </span>
        )}
      </div>
      <label className="block rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-700">
        Lý do thay đổi (bắt buộc khi có nội dung thay đổi)
        <textarea value={changeReason} onChange={event => setChangeReason(event.target.value)} maxLength={500} rows={2} placeholder="Ví dụ: Cập nhật biểu mẫu sau đợt rà soát quy trình..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
      </label>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-lg font-bold text-slate-900">Thông tin bộ ấn phẩm công khai</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Tiêu đề
            <input value={culture.title} maxLength={160} onChange={event => updateCulture(current => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Thông điệp
            <input value={culture.subtitle} maxLength={300} onChange={event => updateCulture(current => ({ ...current, subtitle: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal" />
          </label>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Nội dung công khai ({culture.sections.length}/30)</h3>
            <p className="text-sm text-slate-600">Chỉ các mục được bật “Xuất bản” mới xuất hiện trên website và ấn phẩm. Chỉ đưa thông tin giới thiệu khái quát; không nhập quy trình, chính sách nhân sự, dữ liệu khách hàng hoặc nội dung nội bộ.</p>
          </div>
          <button
            type="button"
            onClick={addCompanyHistory}
            disabled={culture.sections.length >= 30}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--color-primary)] px-3.5 py-2.5 text-sm font-semibold text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary)]/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={16} />
            Thêm lịch sử hình thành và phát triển
          </button>
        </div>
        {culture.sections.map((section, index) => (
          <details
            key={section.id}
            ref={section.id === newSectionId ? newSectionRef : undefined}
            className="group rounded-xl border border-slate-200 bg-white"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4">
              <span className="font-semibold text-slate-900">{String(index + 1).padStart(2, "0")} · {section.title || "Mục chưa có tiêu đề"}</span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${section.published ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                {section.published ? "Đang xuất bản" : "Bản nháp"}
              </span>
            </summary>
            <div className="grid gap-4 border-t border-slate-100 p-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Tiêu đề
                <input value={section.title} maxLength={120} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, title: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Đường dẫn (slug)
                <input value={section.slug} maxLength={100} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, slug: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Tóm tắt
                <textarea value={section.summary} maxLength={500} rows={2} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, summary: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Nội dung
                <textarea value={section.content} maxLength={20000} rows={8} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, content: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Thông điệp nổi bật
                <textarea value={section.highlight} maxLength={500} rows={2} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, highlight: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Thứ tự hiển thị
                <input type="number" min={1} max={999} value={section.order} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, order: Number(event.target.value) } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 md:col-span-2">
                <input type="checkbox" checked={section.published} onChange={event => updateCulture(current => ({ ...current, sections: current.sections.map(item => item.id === section.id ? { ...item, published: event.target.checked } : item) }))} className="size-4 accent-emerald-700" />
                Xuất bản nội dung này trên website và ấn phẩm
              </label>
            </div>
          </details>
        ))}
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Sáu giá trị cốt lõi</h3>
          <p className="text-sm text-slate-600">Được sử dụng trên trang văn hóa và poster công khai.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {culture.values.map((value, index) => (
            <div key={value.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Giá trị {index + 1}</p>
              <label className="block text-sm font-medium text-slate-700">
                Tên giá trị
                <input value={value.title} maxLength={120} onChange={event => updateCulture(current => ({ ...current, values: current.values.map(item => item.id === value.id ? { ...item, title: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Diễn giải
                <textarea value={value.description} maxLength={1000} rows={3} onChange={event => updateCulture(current => ({ ...current, values: current.values.map(item => item.id === value.id ? { ...item, description: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">30 quy chế nội bộ · VH-01 đến VH-30</h3>
          <p className="text-sm text-slate-600">Chỉ dành cho người có quyền quản trị. Trạng thái không tự ban hành quy chế và không làm nội dung xuất hiện công khai.</p>
        </div>
        {culture.policies.map(policy => (
          <details key={policy.code} className="rounded-xl border border-violet-200 bg-violet-50/50">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4">
              <span className="font-semibold text-slate-900"><span className="mr-2 rounded bg-violet-100 px-2 py-1 text-xs text-violet-800">{policy.code}</span>{policy.title}</span>
              <span className="text-sm font-medium text-violet-800">{policyStatuses.find(status => status.value === policy.status)?.label}</span>
            </summary>
            <div className="grid gap-4 border-t border-violet-100 p-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Tên quy chế
                <input value={policy.title} maxLength={160} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, title: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Trạng thái
                <select value={policy.status} onChange={event => {
                  const status = event.target.value as CulturePolicyStatus;
                  updateCulture(current => ({
                    ...current,
                    policies: current.policies.map(item => item.code === policy.code
                      ? {
                        ...item,
                        status,
                        ...(status === "draft" || status === "review"
                          ? { approver: "", approvalDate: "", effectiveDate: "" }
                          : status === "approved" ? { effectiveDate: "" } : {}),
                      }
                      : item),
                  }));
                }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                  {policyStatuses.map(status => <option key={status.value} value={status.value} disabled={!canAdvanceToStatus(policy.status, status.value)}>{status.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Tóm tắt
                <textarea value={policy.summary} maxLength={500} rows={2} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, summary: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Nội dung nội bộ
                <textarea value={policy.content} maxLength={30000} rows={8} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, content: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Phiên bản
                <input value={policy.version} maxLength={30} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, version: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người phụ trách (bắt buộc trước khi rà soát)
                <input value={policy.owner} maxLength={120} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, owner: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người rà soát (bắt buộc trước khi rà soát)
                <input value={policy.reviewer} maxLength={120} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, reviewer: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người phê duyệt
                <input value={policy.approver} maxLength={120} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, approver: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Ngày phê duyệt
                <DateInput value={policy.approvalDate} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, approvalDate: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Ngày hiệu lực dự kiến
                <DateInput value={policy.effectiveDate} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, effectiveDate: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Ghi chú rà soát
                <textarea value={policy.notes} maxLength={2000} rows={3} onChange={event => updateCulture(current => ({ ...current, policies: current.policies.map(item => item.code === policy.code ? { ...item, notes: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
            </div>
          </details>
        ))}
      </section>

      <section className="culture-form-editor space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900">20 biểu mẫu nội bộ · BM-01 đến BM-20</h3>
          <p className="text-sm text-slate-600">Chỉnh nội dung mẫu, sau đó chọn biểu mẫu và in hoặc lưu PDF A4. Không đưa dữ liệu điền thực tế lên website công khai.</p>
        </div>
        <label className="block max-w-xl text-sm font-medium text-slate-700">
          Biểu mẫu đang chỉnh
          <select value={selectedFormCode} onChange={event => setSelectedFormCode(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
            {culture.forms.map(form => <option key={form.code} value={form.code}>{form.code} · {form.title}</option>)}
          </select>
        </label>
        {culture.forms.map(form => (
          <details key={form.code} open={form.code === selectedFormCode} onToggle={event => {
            if (event.currentTarget.open) setSelectedFormCode(form.code);
          }} className="rounded-lg border border-slate-200">
            <summary className="cursor-pointer p-4 font-semibold text-slate-900">{form.code} · {form.title}</summary>
            <div className="grid gap-4 border-t border-slate-100 p-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Tên biểu mẫu
                <input value={form.title} maxLength={160} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, title: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Phiên bản mẫu
                <input value={form.version} maxLength={30} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, version: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Trạng thái mẫu
                <select value={form.status} onChange={event => {
                  const status = event.target.value as CulturePolicyStatus;
                  updateCulture(current => ({
                    ...current,
                    forms: current.forms.map(item => item.code === form.code
                      ? {
                        ...item,
                        status,
                        ...(status === "draft" || status === "review"
                          ? { approver: "", approvalDate: "", effectiveDate: "" }
                          : status === "approved" ? { effectiveDate: "" } : {}),
                      }
                      : item),
                  }));
                }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                  {policyStatuses.map(status => <option key={status.value} value={status.value} disabled={!canAdvanceToStatus(form.status, status.value)}>{status.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người phụ trách (bắt buộc trước khi rà soát)
                <input value={form.owner} maxLength={120} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, owner: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người rà soát (bắt buộc trước khi rà soát)
                <input value={form.reviewer} maxLength={120} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, reviewer: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Người phê duyệt
                <input value={form.approver} maxLength={120} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, approver: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Ngày phê duyệt
                <DateInput value={form.approvalDate} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, approvalDate: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Ngày hiệu lực
                <DateInput value={form.effectiveDate} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, effectiveDate: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Mục đích / hướng dẫn
                <textarea value={form.purpose} maxLength={500} rows={2} onChange={event => updateCulture(current => ({ ...current, forms: current.forms.map(item => item.code === form.code ? { ...item, purpose: event.target.value } : item) }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="text-sm font-medium text-slate-700 md:col-span-2">
                Các trường cần điền (mỗi trường một dòng)
                <textarea value={form.fields.join("\n")} maxLength={3000} rows={6} onChange={event => updateCulture(current => ({
                  ...current,
                  forms: current.forms.map(item => item.code === form.code
                    ? { ...item, fields: event.target.value.split("\n").map(field => field.trim()).filter(Boolean) }
                    : item),
                }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              {form.code === selectedFormCode && (
                <button type="button" onClick={printForm} className="inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--color-primary)] px-4 py-2 font-semibold text-[var(--color-primary)] hover:bg-slate-50 md:col-span-2">
                  <Printer size={17} /> In / lưu PDF biểu mẫu A4
                </button>
              )}
            </div>
          </details>
        ))}
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-lg font-bold text-slate-900">Lịch sử phiên bản</h3>
        <p className="text-sm text-slate-600">Tối đa 20 lần cập nhật gần nhất, gồm lý do, người cập nhật, thời điểm và giá trị trước/sau. Lịch sử chỉ dành cho quản trị.</p>
        {history.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Chưa có thay đổi được ghi nhận.</p>
        ) : history.map(revision => (
          <details key={revision.id} className="rounded-lg border border-slate-200">
            <summary className="cursor-pointer p-4">
              <span className="font-semibold text-slate-900">{new Date(revision.updatedAt).toLocaleString("vi-VN")} · {revision.updatedBy || "Quản trị viên"}</span>
              <span className="mt-1 block text-sm text-slate-600">{revision.reason}</span>
            </summary>
            <div className="space-y-3 border-t border-slate-100 p-4">
              {revision.changes.map((change, index) => (
                <details key={`${revision.id}-${index}`} className="rounded border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-800">{change.category} · {change.code} · {change.label}</summary>
                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-3 text-xs text-slate-700">Trước: {change.before || "(trống)"}</pre>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-emerald-50 p-3 text-xs text-slate-700">Sau: {change.after || "(trống)"}</pre>
                  </div>
                </details>
              ))}
            </div>
          </details>
        ))}
      </section>

      {culture.forms.find(form => form.code === selectedFormCode) && (
        <>
          <style>{`
            @page { size: A4 portrait; margin: 14mm; }
            @media print {
              body * { visibility: hidden !important; }
              #culture-form-print-root, #culture-form-print-root * { visibility: visible !important; }
              #culture-form-print-root { position: absolute !important; inset: 0 auto auto 0 !important; box-sizing: border-box !important; width: 100% !important; padding: 0 !important; color: #17252e !important; }
              .culture-form-editor { display: none !important; }
              * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          `}</style>
          <section id="culture-form-print-root" className="space-y-5 border-2 border-slate-800 bg-white p-8 text-slate-900">
            {(() => {
              const form = culture.forms.find(item => item.code === selectedFormCode)!;
              return (
                <>
                  <header className="border-b-2 border-slate-800 pb-4 text-center">
                    <p className="text-sm font-bold uppercase tracking-widest">CÔNG TY LUẬT TNHH ÁNH DƯƠNG</p>
                    <h2 className="mt-3 text-2xl font-bold">{form.code} · {form.title}</h2>
                    <p className="mt-2 text-sm">{form.purpose}</p>
                    <p className="mt-2 text-xs text-slate-500">Phiên bản {form.version} · {policyStatuses.find(status => status.value === form.status)?.label} · Biểu mẫu nội bộ</p>
                  </header>
                  <div className="space-y-3">
                    {form.fields.map((field, index) => (
                      <div key={`${form.code}-${index}`} className="min-h-[17mm] border-b border-slate-400 pb-2">
                        <p className="text-sm font-semibold">{field}</p>
                      </div>
                    ))}
                  </div>
                  <footer className="grid grid-cols-3 gap-4 pt-5 text-center text-sm">
                    <p>Người lập<br /><br /><br />________________</p>
                    <p>Người rà soát<br /><br /><br />________________</p>
                    <p>Người phê duyệt<br /><br /><br />________________</p>
                  </footer>
                  <p className="border-t border-slate-300 pt-3 text-xs text-slate-500">Mẫu tham khảo nội bộ; cần áp dụng cùng quy chế đã được phê duyệt và rà soát pháp lý trước khi sử dụng.</p>
                </>
              );
            })()}
          </section>
        </>
      )}

      <div className="flex justify-end border-t border-slate-200 pt-5">
        <button type="button" onClick={() => void saveCulture()} disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {isSaving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
          {isSaving ? "Đang lưu..." : "Lưu bộ văn hóa"}
        </button>
      </div>
      </fieldset>
    </section>
  );
}
