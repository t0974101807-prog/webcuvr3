import { Search } from "lucide-react";
import DateInput from "./DateInput";
import type { DocumentRegistryItem } from "./DocumentRegistryDetailPanel";
import { sortDocumentTypesAlphabetically } from "../modules/document_registry/documentRegistryDomain";
import { formatDateDDMMYYYY } from "../utils/dateFormat";

export type DocumentRegistryFilters = {
  query: string;
  year: string;
  typeId: string;
  status: string;
  dateFrom: string;
  dateTo: string;
};

export type DocumentRegistryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type Props = {
  documents: DocumentRegistryItem[];
  types: Array<{ id: string; name: string }>;
  users: any[];
  filters: DocumentRegistryFilters;
  searchInput: string;
  pagination: DocumentRegistryPagination;
  loading: boolean;
  statusLabels: Record<string, string>;
  canEdit: boolean;
  canCancel: boolean;
  onSearchChange: (value: string) => void;
  onFilterChange: (key: keyof DocumentRegistryFilters, value: string) => void;
  onPageChange: (page: number) => void;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onCancel: (document: DocumentRegistryItem) => void;
  onCreateDocument: () => void;
};

function userLabel(user: any) {
  return user?.name || user?.username || "";
}

export default function DocumentRegistryList({
  documents,
  types,
  users,
  filters,
  searchInput,
  pagination,
  loading,
  statusLabels,
  canEdit,
  canCancel,
  onSearchChange,
  onFilterChange,
  onPageChange,
  onSelect,
  onEdit,
  onCancel,
  onCreateDocument,
}: Props) {
  const updateFilter = (key: keyof DocumentRegistryFilters, value: string) => onFilterChange(key, value);
  const sortedTypes = sortDocumentTypesAlphabetically(types);
  const hasActiveFilters = Object.values(filters).some(value => value.trim().length > 0);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-label="Danh sách văn bản">
      <div className="grid min-w-0 grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="relative min-w-0 sm:col-span-2 lg:col-span-2">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" aria-hidden="true" />
          <input value={searchInput} onChange={event => onSearchChange(event.target.value)} placeholder="Tìm số, trích yếu, hồ sơ..." className="w-full min-w-0 rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm" />
        </label>
        <input aria-label="Lọc theo năm" inputMode="numeric" maxLength={4} value={filters.year} onChange={event => updateFilter("year", event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Năm cấp số" className="min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
        <select aria-label="Lọc theo loại văn bản" value={filters.typeId} onChange={event => updateFilter("typeId", event.target.value)} className="min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">Tất cả loại</option>{sortedTypes.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
        </select>
        <select aria-label="Lọc theo trạng thái" value={filters.status} onChange={event => updateFilter("status", event.target.value)} className="min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">Mọi trạng thái</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="flex min-w-0 gap-2">
          <DateInput aria-label="Từ ngày văn bản" value={filters.dateFrom} onChange={event => updateFilter("dateFrom", event.target.value)} className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs" />
          <DateInput aria-label="Đến ngày văn bản" value={filters.dateTo} onChange={event => updateFilter("dateTo", event.target.value)} className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr>
            <th className="px-4 py-3">Số văn bản</th><th className="px-4 py-3">Ngày / loại</th><th className="px-4 py-3">Trích yếu</th><th className="px-4 py-3">Hồ sơ / người phụ trách</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3"><span className="sr-only">Thao tác</span></th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map(document => (
              <tr key={document.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-[var(--color-primary)]">{document.registrationNumber || "—"}</td>
                <td className="px-4 py-3"><span className="block">{formatDateDDMMYYYY(document.documentDate) || document.documentDate}</span><span className="text-xs text-slate-500">{document.typeName}</span></td>
                <td className="max-w-sm px-4 py-3 font-medium text-slate-800">{document.title}</td>
                <td className="px-4 py-3"><span className="block">{document.caseId || "Văn bản độc lập"}</span><span className="text-xs text-slate-500">{userLabel(users.find(item => Number(item.id) === Number(document.responsibleUserId))) || "Chưa phân công"}</span></td>
                <td className="whitespace-nowrap px-4 py-3">{statusLabels[document.status] || document.status}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => onSelect(document.id)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white">Chi tiết</button>
                    {canEdit && ["REGISTERED", "ISSUED"].includes(document.status) && <button type="button" onClick={() => onEdit(document.id)} className="rounded-md border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50">Chỉnh sửa</button>}
                    {canCancel && ["REGISTERED", "ISSUED"].includes(document.status) && <button type="button" onClick={() => onCancel(document)} className="rounded-md border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">Hủy văn bản</button>}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && documents.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center">
                  <p className="font-medium text-slate-700">{hasActiveFilters ? "Không có văn bản phù hợp với bộ lọc." : "Sổ đăng ký chưa có văn bản."}</p>
                  {!hasActiveFilters && (
                    <>
                      <p className="mt-1 text-sm text-slate-500">Bắt đầu soạn nội dung, xem trước và lưu để cấp số tự động.</p>
                      <button type="button" onClick={onCreateDocument} className="mt-4 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90">Soạn văn bản đầu tiên</button>
                    </>
                  )}
                </td>
              </tr>
            )}
            {loading && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Đang tải sổ đăng ký…</td></tr>}
          </tbody>
        </table>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
        <span>Trang {pagination.page} / {Math.max(1, pagination.totalPages)}</span>
        <div className="flex gap-2">
          <button type="button" disabled={pagination.page <= 1 || loading} onClick={() => onPageChange(pagination.page - 1)} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40">Trước</button>
          <button type="button" disabled={pagination.page >= pagination.totalPages || loading} onClick={() => onPageChange(pagination.page + 1)} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40">Sau</button>
        </div>
      </footer>
    </section>
  );
}
