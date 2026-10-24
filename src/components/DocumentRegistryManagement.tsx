import { useState, type FormEvent } from "react";
import { ShieldCheck, Tags } from "lucide-react";

type RegistryType = {
  id: string;
  name: string;
  code: string;
  typeGroup: string;
  description: string;
  isActive: number | boolean;
};

type Props = {
  types: RegistryType[];
  pendingRequests: any[];
  busy: boolean;
  onUpdateType: (typeId: string, metadata: { name: string; group: string; description: string }) => void;
  onSetTypeActive: (typeId: string, isActive: boolean) => void;
  onCreateType: (input: { id: string; name: string; code: string; group: string; description: string }) => void;
  onRetireType: (typeId: string) => void;
  onReviewRequest: (request: any) => void;
};

export default function DocumentRegistryManagement({
  types,
  pendingRequests,
  busy,
  onUpdateType,
  onSetTypeActive,
  onCreateType,
  onRetireType,
  onReviewRequest,
}: Props) {
  const [metadata, setMetadata] = useState<Record<string, { name: string; group: string; description: string }>>({});
  const [retiringTypeId, setRetiringTypeId] = useState("");
  const [newType, setNewType] = useState({ name: "", code: "", group: "", description: "" });
  const [formError, setFormError] = useState("");

  const submitNewType = (event: FormEvent) => {
    event.preventDefault();
    const id = newType.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id) {
      setFormError("Tên loại văn bản không hợp lệ.");
      return;
    }
    setFormError("");
    onCreateType({ id, ...newType });
    setNewType({ name: "", code: "", group: "", description: "" });
  };

  return (
    <section className="space-y-5 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:p-5" aria-labelledby="document-registry-management-title">
      <div className="flex items-start gap-3">
        <span className="rounded-md bg-white p-2 text-[var(--color-primary)]"><ShieldCheck size={19} aria-hidden="true" /></span>
        <div>
          <h2 id="document-registry-management-title" className="font-serif text-lg font-bold text-slate-800">Quản trị sổ đăng ký</h2>
          <p className="mt-1 text-sm text-slate-600">Nhân sự có quyền đăng ký được cấp số ngay khi lưu. Cấp có thẩm quyền chỉ duyệt yêu cầu chỉnh sửa văn bản đã đăng ký.</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Cấp số tự động</h3>
          <p className="mt-1 text-sm text-slate-600">Số được cấp ngay khi nhân sự có quyền đăng ký lưu văn bản.</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <Tags size={17} className="text-[var(--color-primary)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-800">Danh mục loại văn bản và mã</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {types.map(type => {
            const typeMetadata = metadata[type.id] || {
              name: type.name,
              group: type.typeGroup,
              description: type.description || "",
            };
            return (
              <div key={type.id} className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(12rem,1fr)_minmax(8rem,0.6fr)_minmax(8rem,0.6fr)_auto] md:items-center">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold text-slate-500">
                    <span>Tên loại</span>
                    <input maxLength={200} value={typeMetadata.name} onChange={event => setMetadata(current => ({ ...current, [type.id]: { ...typeMetadata, name: event.target.value } }))} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal text-slate-800" />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-500">
                    <span>Nhóm</span>
                    <input maxLength={100} value={typeMetadata.group} onChange={event => setMetadata(current => ({ ...current, [type.id]: { ...typeMetadata, group: event.target.value } }))} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal text-slate-800" />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-slate-500 sm:col-span-2">
                    <span>Mô tả</span>
                    <input maxLength={1000} value={typeMetadata.description} onChange={event => setMetadata(current => ({ ...current, [type.id]: { ...typeMetadata, description: event.target.value } }))} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm font-normal text-slate-800" />
                  </label>
                  <p className="text-xs text-slate-500 sm:col-span-2">{type.isActive ? "Đang sử dụng" : "Chưa hoạt động"}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-slate-700">{type.code}</span>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <button type="button" onClick={() => onUpdateType(type.id, typeMetadata)} disabled={busy || !typeMetadata.name.trim() || !typeMetadata.group.trim()} className="rounded-md border border-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-primary)] hover:bg-slate-50 disabled:opacity-50">Lưu thông tin</button>
                  {Boolean(type.isActive) && (
                    retiringTypeId === type.id ? (
                      <>
                        <span className="self-center text-xs text-rose-700">Xác nhận ngừng sử dụng?</span>
                        <button type="button" onClick={() => { onRetireType(type.id); setRetiringTypeId(""); }} disabled={busy} className="rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Xác nhận</button>
                        <button type="button" onClick={() => setRetiringTypeId("")} disabled={busy} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Không</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setRetiringTypeId(type.id)} disabled={busy} className="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                        Ngừng dùng
                      </button>
                    )
                  )}
                  {!Boolean(type.isActive) && (
                    <button type="button" onClick={() => onSetTypeActive(type.id, true)} disabled={busy} className="rounded-md border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
                      Kích hoạt
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form onSubmit={submitNewType} className="grid gap-3 rounded-md border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <h3 className="sm:col-span-2 text-sm font-bold text-slate-800">Thêm loại văn bản</h3>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>Tên</span>
          <input required maxLength={200} value={newType.name} onChange={event => setNewType(current => ({ ...current, name: event.target.value }))} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>Mã loại văn bản</span>
          <input required maxLength={16} value={newType.code} onChange={event => setNewType(current => ({ ...current, code: event.target.value.toUpperCase() }))} className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm font-normal" />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>Nhóm</span>
          <input required maxLength={100} value={newType.group} onChange={event => setNewType(current => ({ ...current, group: event.target.value }))} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>Mô tả</span>
          <input maxLength={1000} value={newType.description} onChange={event => setNewType(current => ({ ...current, description: event.target.value }))} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal" />
        </label>
        {formError && <p role="alert" className="sm:col-span-2 text-sm text-rose-700">{formError}</p>}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="rounded-md border border-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-[var(--color-primary)] disabled:opacity-50">Thêm loại văn bản</button>
        </div>
      </form>

      <div className="rounded-md border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-bold text-slate-800">Yêu cầu chỉnh sửa cần duyệt ({pendingRequests.length})</h3>
        {pendingRequests.length === 0 ? <p className="text-sm text-slate-500">Không có yêu cầu đang chờ duyệt.</p> : (
          <ul className="divide-y divide-slate-100">
            {pendingRequests.map(request => (
              <li key={request.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-slate-800">{request.registrationNumber} · {request.title}</p>
                  <p className="mt-1 text-sm text-slate-600">{request.requesterName}: {request.reason}</p>
                </div>
                <button type="button" onClick={() => onReviewRequest(request)} className="shrink-0 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Xem xét</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
