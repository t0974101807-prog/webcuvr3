import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../erp/erpApi";

type LeadStage = "new" | "contacted" | "consultation" | "proposal" | "won" | "lost";
type Activity = {
  id: string;
  type: string;
  title: string;
  content: string;
  occurred_at: string;
  created_by_name?: string;
};
type Lead = {
  id: string;
  name: string;
  organization: string;
  phone: string;
  email: string;
  source: string;
  service_interest: string;
  notes: string;
  stage: LeadStage;
  owner_id: number;
  next_follow_up_at: string | null;
  converted_entity_type: string | null;
  converted_entity_id: string | null;
  activities?: Activity[];
};

const stages: LeadStage[] = ["new", "contacted", "consultation", "proposal", "won", "lost"];
const newLeadDefaults = { name: "", organization: "", phone: "", email: "", source: "", service_interest: "", notes: "", next_follow_up_at: "" };

function toLocalDateTimeInput(value: string | null): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function CRMBoard({ language, canLinkEntities }: { language: "vi" | "en"; canLinkEntities: boolean }) {
  const vi = language === "vi";
  const [leads, setLeads] = useState<Lead[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [newLead, setNewLead] = useState(newLeadDefaults);
  const [activity, setActivity] = useState({ type: "note", title: "", content: "", next_follow_up_at: "" });
  const [entity, setEntity] = useState({ entity_type: "client", entity_id: "" });
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadLeads = useCallback(async () => {
    try {
      const response = await api.req(`/api/crm/leads?q=${encodeURIComponent(query)}`);
      if (!response?.success || !Array.isArray(response.data)) throw new Error(response?.error || "Invalid CRM response");
      setLeads(response.data);
      if (selectedId && !response.data.some((lead: Lead) => lead.id === selectedId)) {
        setSelectedId("");
        setSelected(null);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : (vi ? "Không thể tải CRM." : "Could not load CRM."));
    }
  }, [query, selectedId, vi]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setSelected(null);
      return;
    }
    try {
      const response = await api.req(`/api/crm/leads/${encodeURIComponent(id)}`);
      if (!response?.success || !response.data) throw new Error(response?.error || "Invalid lead response");
      setSelected(response.data);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : (vi ? "Không thể tải lead." : "Could not load lead."));
    }
  }, [vi]);

  useEffect(() => { void loadLeads(); }, [loadLeads]);
  useEffect(() => { void loadDetail(selectedId); }, [loadDetail, selectedId]);

  const runAction = async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
      await loadLeads();
      if (selectedId) await loadDetail(selectedId);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : (vi ? "Thao tác thất bại." : "Action failed."));
    } finally {
      setBusy(false);
    }
  };

  const createLead = async (event: FormEvent) => {
    event.preventDefault();
    await runAction(async () => {
      const response = await api.req("/api/crm/leads", "POST", newLead);
      if (!response?.success) throw new Error(response?.error || "Could not create lead");
      setSelectedId(response.id);
      setNewLead(newLeadDefaults);
    }, vi ? "Đã tạo lead." : "Lead created.");
  };

  const updateLead = async (patch: Record<string, string>) => {
    if (!selected) return;
    await runAction(async () => {
      const response = await api.req(`/api/crm/leads/${encodeURIComponent(selected.id)}`, "PATCH", patch);
      if (!response?.success) throw new Error(response?.error || "Could not update lead");
    }, vi ? "Đã lưu thay đổi." : "Changes saved.");
  };

  const addActivity = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    await runAction(async () => {
      const response = await api.req(`/api/crm/leads/${encodeURIComponent(selected.id)}/activities`, "POST", activity);
      if (!response?.success) throw new Error(response?.error || "Could not save activity");
      setActivity({ type: "note", title: "", content: "", next_follow_up_at: "" });
    }, vi ? "Đã ghi nhận hoạt động." : "Activity recorded.");
  };

  const convertLead = async () => {
    if (!selected) return;
    await runAction(async () => {
      const response = await api.req(`/api/crm/leads/${encodeURIComponent(selected.id)}/convert`, "POST", entity);
      if (!response?.success) throw new Error(response?.error || "Could not link lead");
    }, vi ? "Đã liên kết lead." : "Lead linked.");
  };

  const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500";
  const labelClass = "mb-1 block text-xs font-semibold text-slate-600";
  const stageNames: Record<LeadStage, string> = vi
    ? { new: "Mới", contacted: "Đã liên hệ", consultation: "Tư vấn", proposal: "Đề xuất", won: "Thành công", lost: "Không tiếp tục" }
    : { new: "New", contacted: "Contacted", consultation: "Consultation", proposal: "Proposal", won: "Won", lost: "Lost" };

  return (
    <div className="grid gap-5 px-4 md:px-6 xl:grid-cols-[minmax(280px,0.85fr)_minmax(420px,1.5fr)]">
      <section className="space-y-4">
        <form onSubmit={createLead} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">{vi ? "Tạo lead mới" : "Create a lead"}</h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <label><span className={labelClass}>{vi ? "Tên liên hệ *" : "Contact name *"}</span><input required maxLength={160} className={fieldClass} value={newLead.name} onChange={e => setNewLead({ ...newLead, name: e.target.value })} /></label>
            <label><span className={labelClass}>{vi ? "Tổ chức" : "Organization"}</span><input maxLength={160} className={fieldClass} value={newLead.organization} onChange={e => setNewLead({ ...newLead, organization: e.target.value })} /></label>
            <label><span className={labelClass}>{vi ? "Điện thoại" : "Phone"}</span><input maxLength={50} className={fieldClass} value={newLead.phone} onChange={e => setNewLead({ ...newLead, phone: e.target.value })} /></label>
            <label><span className={labelClass}>Email</span><input type="email" maxLength={254} className={fieldClass} value={newLead.email} onChange={e => setNewLead({ ...newLead, email: e.target.value })} /></label>
            <label><span className={labelClass}>{vi ? "Nguồn" : "Source"}</span><input maxLength={100} className={fieldClass} value={newLead.source} onChange={e => setNewLead({ ...newLead, source: e.target.value })} /></label>
            <label><span className={labelClass}>{vi ? "Nhu cầu pháp lý" : "Legal service interest"}</span><input maxLength={160} className={fieldClass} value={newLead.service_interest} onChange={e => setNewLead({ ...newLead, service_interest: e.target.value })} /></label>
            <label className="sm:col-span-2 xl:col-span-1 2xl:col-span-2"><span className={labelClass}>{vi ? "Nhắc việc tiếp theo" : "Next follow-up"}</span><input type="datetime-local" className={fieldClass} value={newLead.next_follow_up_at} onChange={e => setNewLead({ ...newLead, next_follow_up_at: e.target.value })} /></label>
          </div>
          <button disabled={busy} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{vi ? "Thêm lead" : "Add lead"}</button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{vi ? `Pipeline (${leads.length})` : `Pipeline (${leads.length})`}</h3>
            <button type="button" onClick={() => void loadLeads()} className="text-xs font-semibold text-blue-700">{vi ? "Làm mới" : "Refresh"}</button>
          </div>
          <input className={fieldClass} placeholder={vi ? "Tìm tên, tổ chức, điện thoại..." : "Search name, organization, phone..."} value={query} onChange={e => setQuery(e.target.value)} />
          <div className="mt-3 max-h-[58vh] space-y-2 overflow-auto">
            {leads.map(lead => (
              <button key={lead.id} type="button" onClick={() => setSelectedId(lead.id)} className={`w-full rounded-lg border p-3 text-left transition ${selectedId === lead.id ? "border-blue-400 bg-blue-50" : "border-slate-100 hover:border-slate-300"}`}>
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">{lead.name}</span>
                    <span className="block truncate text-xs text-slate-500">{lead.organization || lead.phone || lead.email}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{stageNames[lead.stage]}</span>
                </span>
                {lead.next_follow_up_at && <span className="mt-2 block text-[11px] text-amber-700">{vi ? "Nhắc:" : "Follow-up:"} {new Date(lead.next_follow_up_at).toLocaleString(vi ? "vi-VN" : "en-US")}</span>}
              </button>
            ))}
            {leads.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{vi ? "Chưa có lead phù hợp." : "No matching leads yet."}</p>}
          </div>
        </div>
      </section>

      <section className="min-h-[400px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        {error && <div role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {notice && <div role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
        {!selected ? (
          <div className="flex h-full min-h-[300px] items-center justify-center text-sm text-slate-500">{vi ? "Chọn một lead để xem tư vấn, đề xuất và hoạt động." : "Select a lead to view consultations, proposals, and activities."}</div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-bold text-slate-900">{selected.name}</h3><p className="text-sm text-slate-500">{selected.organization || selected.phone || selected.email}</p></div>
              <select aria-label={vi ? "Trạng thái pipeline" : "Pipeline stage"} disabled={busy || Boolean(selected.converted_entity_type)} className={fieldClass + " w-auto"} value={selected.stage} onChange={e => void updateLead({ stage: e.target.value })}>
                {stages.map(stage => <option key={stage} value={stage}>{stageNames[stage]}</option>)}
              </select>
            </div>

            <form onSubmit={event => {
              event.preventDefault();
              void updateLead({
                name: selected.name,
                organization: selected.organization,
                phone: selected.phone,
                email: selected.email,
                source: selected.source,
                service_interest: selected.service_interest,
                notes: selected.notes,
                next_follow_up_at: selected.next_follow_up_at || "",
              });
            }} className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
              <label><span className={labelClass}>{vi ? "Tên liên hệ" : "Contact name"}</span><input required maxLength={160} className={fieldClass} value={selected.name} onChange={e => setSelected({ ...selected, name: e.target.value })} /></label>
              <label><span className={labelClass}>{vi ? "Tổ chức" : "Organization"}</span><input maxLength={160} className={fieldClass} value={selected.organization} onChange={e => setSelected({ ...selected, organization: e.target.value })} /></label>
              <label><span className={labelClass}>{vi ? "Điện thoại" : "Phone"}</span><input maxLength={50} className={fieldClass} value={selected.phone} onChange={e => setSelected({ ...selected, phone: e.target.value })} /></label>
              <label><span className={labelClass}>Email</span><input type="email" maxLength={254} className={fieldClass} value={selected.email} onChange={e => setSelected({ ...selected, email: e.target.value })} /></label>
              <label><span className={labelClass}>{vi ? "Nguồn" : "Source"}</span><input maxLength={100} className={fieldClass} value={selected.source} onChange={e => setSelected({ ...selected, source: e.target.value })} /></label>
              <label><span className={labelClass}>{vi ? "Nhu cầu pháp lý" : "Legal service interest"}</span><input maxLength={160} className={fieldClass} value={selected.service_interest} onChange={e => setSelected({ ...selected, service_interest: e.target.value })} /></label>
              <label><span className={labelClass}>{vi ? "Nhắc việc tiếp theo" : "Next follow-up"}</span><input type="datetime-local" className={fieldClass} value={toLocalDateTimeInput(selected.next_follow_up_at)} onChange={e => setSelected({ ...selected, next_follow_up_at: e.target.value })} /></label>
              <label className="sm:col-span-2"><span className={labelClass}>{vi ? "Ghi chú" : "Notes"}</span><textarea maxLength={4000} className={`${fieldClass} min-h-20`} value={selected.notes} onChange={e => setSelected({ ...selected, notes: e.target.value })} /></label>
              {selected.converted_entity_type && <p className="font-semibold text-emerald-700 sm:col-span-2">{vi ? "Đã liên kết:" : "Linked to:"} {selected.converted_entity_type} · {selected.converted_entity_id}</p>}
              {!selected.converted_entity_type && <button disabled={busy} className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{vi ? "Lưu thông tin" : "Save details"}</button>}
            </form>

            {!selected.converted_entity_type && (
              <form onSubmit={addActivity} className="rounded-lg border border-slate-200 p-3">
                <h4 className="mb-3 text-sm font-bold">{vi ? "Ghi nhận tương tác / nhắc việc" : "Log interaction / follow-up"}</h4>
                <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
                  <select className={fieldClass} value={activity.type} onChange={e => setActivity({ ...activity, type: e.target.value })}>
                    {["note", "call", "email", "meeting", "proposal", "follow_up"].map(type => <option key={type} value={type}>{({ note: vi ? "Ghi chú" : "Note", call: vi ? "Cuộc gọi" : "Call", email: "Email", meeting: vi ? "Cuộc họp" : "Meeting", proposal: vi ? "Đề xuất" : "Proposal", follow_up: vi ? "Nhắc việc" : "Follow-up" } as Record<string, string>)[type]}</option>)}
                  </select>
                  <input required maxLength={160} className={fieldClass} placeholder={vi ? "Tiêu đề hoạt động" : "Activity title"} value={activity.title} onChange={e => setActivity({ ...activity, title: e.target.value })} />
                </div>
                <textarea maxLength={4000} className={`${fieldClass} mt-2 min-h-20`} placeholder={vi ? "Nội dung / kết quả trao đổi" : "Details / outcome"} value={activity.content} onChange={e => setActivity({ ...activity, content: e.target.value })} />
                {activity.type === "follow_up" && <label className="mt-2 block"><span className={labelClass}>{vi ? "Thời điểm cần nhắc" : "Reminder time"}</span><input required type="datetime-local" className={fieldClass} value={activity.next_follow_up_at} onChange={e => setActivity({ ...activity, next_follow_up_at: e.target.value })} /></label>}
                <button disabled={busy} className="mt-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{vi ? "Lưu hoạt động" : "Log activity"}</button>
              </form>
            )}

            {canLinkEntities && !selected.converted_entity_type && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                <h4 className="text-sm font-bold text-slate-800">{vi ? "Liên kết khách hàng / hồ sơ hiện có" : "Link existing client / case"}</h4>
                <p className="mt-1 text-xs text-slate-500">{vi ? "Không tạo tài khoản khách hàng hoặc hồ sơ mới. Chức năng này chỉ liên kết bản ghi đã tồn tại." : "Does not create client accounts or cases; links an existing record only."}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <select className={fieldClass + " w-auto"} value={entity.entity_type} onChange={e => setEntity({ ...entity, entity_type: e.target.value })}>
                    <option value="client">{vi ? "Khách hàng" : "Client"}</option>
                    <option value="case">{vi ? "Hồ sơ ERP" : "ERP case"}</option>
                  </select>
                  <input className={`${fieldClass} min-w-40 flex-1`} placeholder={vi ? "ID bản ghi hiện có" : "Existing record ID"} value={entity.entity_id} onChange={e => setEntity({ ...entity, entity_id: e.target.value })} />
                  <button type="button" disabled={busy || !entity.entity_id.trim()} onClick={() => void convertLead()} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{vi ? "Liên kết" : "Link"}</button>
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-3 text-sm font-bold">{vi ? "Dòng thời gian" : "Timeline"}</h4>
              <div className="space-y-3">
                {(selected.activities || []).map(item => (
                  <article key={item.id} className="border-l-2 border-blue-200 pl-3">
                    <p className="text-sm font-semibold text-slate-800">{item.title}</p>
                    <p className="whitespace-pre-wrap text-sm text-slate-600">{item.content}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{new Date(item.occurred_at).toLocaleString(vi ? "vi-VN" : "en-US")} · {item.created_by_name || ""}</p>
                  </article>
                ))}
                {(selected.activities || []).length === 0 && <p className="text-sm text-slate-500">{vi ? "Chưa có hoạt động." : "No activity recorded."}</p>}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
