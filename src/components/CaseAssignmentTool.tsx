import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, Shuffle, Users } from "lucide-react";
import { fetchApi } from "../utils/api";
import { MAX_CASE_ASSIGNMENT_BATCH, type AssignmentMode } from "../modules/cases/caseAssignment";

interface AssignmentRecord {
  id: string;
  systemId: string;
  title: string;
  client: string;
  category: string;
  status: string;
  mainAssignee: string;
  specialistAssignee: string;
}

interface AssignmentStaff {
  id: string | number;
  name: string;
  username: string;
  practice_areas?: string;
}

interface DistributionResult {
  caseId: string;
  title: string;
  category: string;
  lawyer: string;
  specialist: string;
  areaFallback: { lawyer: boolean; specialist: boolean };
}

interface AssignmentOptions {
  records: AssignmentRecord[];
  lawyers: AssignmentStaff[];
  specialists: AssignmentStaff[];
}

const labels: Record<AssignmentMode, string> = {
  area: "Theo lĩnh vực · ưu tiên người ít hồ sơ, xoay vòng",
  random: "Ngẫu nhiên trong nhóm nhân sự",
};

export default function CaseAssignmentTool({ onManageUsers }: { onManageUsers?: () => void }) {
  const [options, setOptions] = useState<AssignmentOptions>({ records: [], lawyers: [], specialists: [] });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [lawyerMode, setLawyerMode] = useState<AssignmentMode>("area");
  const [specialistMode, setSpecialistMode] = useState<AssignmentMode>("area");
  const [caseOrder, setCaseOrder] = useState<AssignmentMode>("area");
  const [randomCount, setRandomCount] = useState(5);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [selectionNotice, setSelectionNotice] = useState("");
  const [result, setResult] = useState<DistributionResult[]>([]);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchApi("/api/case-assignments/options");
      const payload = await response.json();
      if (!response.ok || payload?.success !== true) {
        throw new Error(payload?.error || `Không thể tải danh sách phân công (HTTP ${response.status}).`);
      }
      setOptions({
        records: Array.isArray(payload.records) ? payload.records : [],
        lawyers: Array.isArray(payload.lawyers) ? payload.lawyers : [],
        specialists: Array.isArray(payload.specialists) ? payload.specialists : [],
      });
      setSelectedIds([]);
      setConfirming(false);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách phân công.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const areas = useMemo(
    () => Array.from(new Set(options.records.map((record) => record.category).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [options.records],
  );
  const visibleRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return options.records.filter((record) => {
      if (areaFilter !== "all" && record.category !== areaFilter) return false;
      if (!query) return true;
      return [record.title, record.systemId, record.client, record.mainAssignee, record.specialistAssignee]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [areaFilter, options.records, search]);
  const selectedRecords = useMemo(
    () => options.records.filter((record) => selectedIds.includes(record.id)),
    [options.records, selectedIds],
  );
  const selectedAlreadyAssigned = selectedRecords.filter(
    (record) => record.mainAssignee || record.specialistAssignee,
  ).length;

  const toggleRecord = (id: string) => {
    setConfirming(false);
    setSelectionNotice("");
    if (!selectedIds.includes(id) && selectedIds.length >= MAX_CASE_ASSIGNMENT_BATCH) {
      setSelectionNotice(`Mỗi lượt chỉ có thể chọn tối đa ${MAX_CASE_ASSIGNMENT_BATCH} hồ sơ.`);
      return;
    }
    setSelectedIds(selectedIds.includes(id)
      ? selectedIds.filter((selectedId) => selectedId !== id)
      : [...selectedIds, id]);
  };

  const selectVisible = () => {
    setConfirming(false);
    const combined = Array.from(new Set([...selectedIds, ...visibleRecords.map((record) => record.id)]));
    setSelectedIds(combined.slice(0, MAX_CASE_ASSIGNMENT_BATCH));
    setSelectionNotice(combined.length > MAX_CASE_ASSIGNMENT_BATCH
      ? `Đã giới hạn lựa chọn ở ${MAX_CASE_ASSIGNMENT_BATCH} hồ sơ cho mỗi lượt.`
      : "");
  };

  const chooseRandomUnassigned = () => {
    const available = visibleRecords.filter((record) => !record.mainAssignee && !record.specialistAssignee);
    const shuffled = [...available];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    setSelectedIds(shuffled.slice(0, Math.max(1, Math.min(MAX_CASE_ASSIGNMENT_BATCH, randomCount))).map((record) => record.id));
    setSelectionNotice("");
    setConfirming(false);
  };

  const distribute = async () => {
    setSubmitting(true);
    setError("");
    try {
      const response = await fetchApi("/api/case-assignments/distribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseIds: selectedIds, lawyerMode, specialistMode, caseOrder }),
      });
      const payload = await response.json();
      if (!response.ok || payload?.success !== true) {
        throw new Error(payload?.error || `Không thể phân công hồ sơ (HTTP ${response.status}).`);
      }
      setResult(Array.isArray(payload.assignments) ? payload.assignments : []);
      setSelectedIds([]);
      setSelectionNotice("");
      setConfirming(false);
      await loadOptions();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Không thể phân công hồ sơ.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="case-assignment-title">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="case-assignment-title" className="text-xl font-bold text-slate-900">Vòng quay phân chia hồ sơ</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
            Chọn một hoặc nhiều hồ sơ để phân đồng thời cho một luật sư và một chuyên viên. Phân theo lĩnh vực sẽ ưu tiên nhân sự có chuyên môn phù hợp, cân bằng số hồ sơ đang phụ trách và xoay vòng khi hòa tải.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOptions()}
          disabled={loading || submitting}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Tải lại
        </button>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {selectionNotice && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{selectionNotice}</p>}
      {!loading && (!options.lawyers.length || !options.specialists.length) && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="max-w-3xl">
            Chưa thể phân công: cần tài khoản nội bộ có vai trò luật sư và chuyên viên pháp lý. Hãy bổ sung đúng vai trò trong Quản lý tài khoản; khai báo lĩnh vực chuyên môn để ưu tiên ghép theo lĩnh vực.
          </p>
          {onManageUsers && (
            <button
              type="button"
              onClick={onManageUsers}
              className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-950 hover:bg-amber-100"
            >
              Quản lý tài khoản
            </button>
          )}
        </div>
      )}
      {result.length > 0 && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-2 font-bold text-emerald-900"><CheckCircle2 size={18} /> Đã phân công {result.length} hồ sơ.</p>
          <div className="mt-3 max-h-60 space-y-2 overflow-y-auto text-sm text-emerald-950">
            {result.map((item) => (
              <div key={item.caseId} className="flex flex-wrap justify-between gap-x-5 gap-y-1 border-t border-emerald-200 pt-2">
                <span>{item.title || item.caseId}{item.category ? ` · ${item.category}` : ""}</span>
                <span>Luật sư: {item.lawyer} · Chuyên viên: {item.specialist}</span>
              </div>
            ))}
          </div>
          {result.some((item) => item.areaFallback.lawyer || item.areaFallback.specialist) && (
            <p className="mt-3 text-xs text-amber-800">Một số lĩnh vực chưa có nhân sự trùng chuyên môn; các hồ sơ đó được chia cho nhóm nhân sự đủ điều kiện.</p>
          )}
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-3">
        <label className="text-sm font-semibold text-slate-700">
          Thứ tự hồ sơ
          <select value={caseOrder} onChange={(event) => setCaseOrder(event.target.value as AssignmentMode)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
            <option value="area">Xếp theo lĩnh vực</option>
            <option value="random">Xáo trộn ngẫu nhiên</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Cách chọn luật sư
          <select value={lawyerMode} onChange={(event) => setLawyerMode(event.target.value as AssignmentMode)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
            <option value="area">{labels.area}</option>
            <option value="random">{labels.random}</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Cách chọn chuyên viên
          <select value={specialistMode} onChange={(event) => setSpecialistMode(event.target.value as AssignmentMode)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
            <option value="area">{labels.area}</option>
            <option value="random">{labels.random}</option>
          </select>
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
          <Users className="shrink-0 text-indigo-700" size={20} />
          <p className="text-sm text-indigo-950"><strong>{options.lawyers.length}</strong> luật sư đủ điều kiện</p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-cyan-100 bg-cyan-50 p-4">
          <Users className="shrink-0 text-cyan-700" size={20} />
          <p className="text-sm text-cyan-950"><strong>{options.specialists.length}</strong> chuyên viên pháp lý đủ điều kiện</p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <label className="min-w-48 flex-1 text-sm font-semibold text-slate-700">
          Tìm hồ sơ
          <input value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 font-normal" placeholder="Mã hồ sơ, tên vụ việc, khách hàng..." />
        </label>
        <label className="min-w-48 flex-1 text-sm font-semibold text-slate-700">
          Lĩnh vực
          <select value={areaFilter} onChange={(event) => setAreaFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2">
            <option value="all">Tất cả lĩnh vực</option>
            {areas.map((area) => <option key={area} value={area}>{area}</option>)}
          </select>
        </label>
        <button type="button" onClick={selectVisible} disabled={!visibleRecords.length} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
          Chọn {visibleRecords.length} hồ sơ đang lọc
        </button>
        <div className="flex items-end gap-2">
          <label className="text-sm font-semibold text-slate-700">
            Chọn ngẫu nhiên
            <input type="number" min={1} max={MAX_CASE_ASSIGNMENT_BATCH} value={randomCount} onChange={(event) => setRandomCount(Math.max(1, Math.min(MAX_CASE_ASSIGNMENT_BATCH, Number(event.target.value) || 1)))} className="mt-1 block w-24 rounded-lg border border-slate-300 bg-white p-2" />
          </label>
          <button type="button" onClick={chooseRandomUnassigned} disabled={!visibleRecords.some((record) => !record.mainAssignee && !record.specialistAssignee)} className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-800 disabled:opacity-50">
            <Shuffle size={15} /> Hồ sơ chưa phân
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-sm">
          <p className="font-semibold text-slate-800">{selectedIds.length} đã chọn · {visibleRecords.length} hồ sơ phù hợp</p>
          <button type="button" onClick={() => { setSelectedIds([]); setConfirming(false); }} disabled={!selectedIds.length} className="font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40">Bỏ chọn</button>
        </div>
        {loading ? (
          <p role="status" className="p-6 text-center text-sm text-slate-500">Đang tải hồ sơ và nhân sự…</p>
        ) : visibleRecords.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Không có hồ sơ phù hợp.</p>
        ) : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="sticky top-0 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="w-10 px-3 py-3"><span className="sr-only">Chọn</span></th>
                  <th className="px-3 py-3">Hồ sơ</th>
                  <th className="px-3 py-3">Lĩnh vực / trạng thái</th>
                  <th className="px-3 py-3">Luật sư</th>
                  <th className="px-3 py-3">Chuyên viên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRecords.map((record) => (
                  <tr key={record.id} className={selectedIds.includes(record.id) ? "bg-indigo-50/70" : "hover:bg-slate-50"}>
                    <td className="px-3 py-3">
                      <input type="checkbox" aria-label={`Chọn ${record.title}`} checked={selectedIds.includes(record.id)} onChange={() => toggleRecord(record.id)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">{record.title}</p>
                      <p className="text-xs text-slate-500">{record.systemId || record.id}{record.client ? ` · ${record.client}` : ""}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{record.category || "Chưa phân lĩnh vực"}<p className="text-xs text-slate-500">{record.status}</p></td>
                    <td className="px-3 py-3 text-slate-700">{record.mainAssignee || "Chưa phân"}</td>
                    <td className="px-3 py-3 text-slate-700">{record.specialistAssignee || "Chưa phân"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedAlreadyAssigned > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          {selectedAlreadyAssigned} hồ sơ đã có người phụ trách. Nếu tiếp tục, luật sư/chuyên viên phụ trách chính hiện tại sẽ được thay bằng kết quả mới; những người liên quan khác vẫn được giữ quyền truy cập.
        </p>
      )}

      {confirming ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-sm text-indigo-950">Xác nhận phân công <strong>{selectedIds.length} hồ sơ</strong> theo lựa chọn hiện tại? Hệ thống sẽ ghi nhật ký cho từng hồ sơ.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Hủy</button>
            <button type="button" onClick={() => void distribute()} disabled={submitting} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{submitting ? "Đang phân công…" : "Xác nhận phân công"}</button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={!selectedIds.length || selectedIds.length > MAX_CASE_ASSIGNMENT_BATCH || loading || !options.lawyers.length || !options.specialists.length}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Shuffle size={17} /> Tiếp tục phân công {selectedIds.length ? `(${selectedIds.length})` : ""}
        </button>
      )}
      <p className="text-xs leading-relaxed text-slate-500">
        Phân công theo lĩnh vực chỉ ghép nhân sự có lĩnh vực chuyên môn trùng khớp; nếu không có người phù hợp, hệ thống sẽ dùng nhóm nhân sự đủ điều kiện và đánh dấu rõ trong kết quả. Chế độ ngẫu nhiên chọn trong toàn bộ luật sư/chuyên viên nội bộ. Mỗi lần phân công được lưu vào nhật ký kiểm toán.
      </p>
    </section>
  );
}
