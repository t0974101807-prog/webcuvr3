import React from "react";
import { AlertCircle, FileText, Link as LinkIcon, Upload, X } from "lucide-react";
import DateInput from "../DateInput";

export interface LegalDocumentFormData {
  name: string;
  refNumber: string;
  type: string;
  category: string;
  agency: string;
  signer: string;
  dateStr: string;
  effectiveDateStr: string;
  status: string;
  summary: string;
  content: string;
}

interface Props {
  open: boolean;
  editing: boolean;
  formData: LegalDocumentFormData;
  setFormData: React.Dispatch<React.SetStateAction<LegalDocumentFormData>>;
  documentTypes: string[];
  agencies: string[];
  statuses: string[];
  signers: string[];
  isParsingFile: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => void;
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenCitation: () => void;
}

export default function LegalDocumentEditorModal({ open, editing, formData, setFormData, documentTypes, agencies, statuses, signers, isParsingFile, onClose, onSubmit, onFileUpload, onOpenCitation }: Props) {
  if (!open) return null;
  const update = (key: keyof LegalDocumentFormData, value: string) => setFormData((current) => ({ ...current, [key]: value }));

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh] min-h-0">
        <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
          <h2 className="text-xl font-bold flex items-center gap-2 text-[var(--color-primary)]"><FileText />{editing ? "Cập Nhật Văn Bản Pháp Luật" : "Khai Báo Văn Bản Pháp Luật"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition bg-slate-100 p-1.5 rounded-full"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto p-6 max-h-[calc(85vh-160px)] flex-1">
          <form id="add-doc-form" onSubmit={onSubmit} className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 border-b pb-1">1. Thông tin cơ bản</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1.5">Tên văn bản <span className="text-red-500">*</span></label><input required value={formData.name} onChange={(e) => update("name", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg" placeholder="VD: Luật Đất đai năm 2024" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Số ký hiệu</label><input value={formData.refNumber} onChange={(e) => update("refNumber", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Loại văn bản <span className="text-red-500">*</span></label><select required value={formData.type} onChange={(e) => update("type", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg bg-white">{documentTypes.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
                <div className="md:col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1.5">Lĩnh vực <span className="text-red-500">*</span></label><input required value={formData.category} onChange={(e) => update("category", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg" /></div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 border-b pb-1">2. Thẩm quyền ban hành</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Cơ quan ban hành</label><select value={formData.agency} onChange={(e) => update("agency", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg bg-white">{agencies.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Người ký</label><input required value={formData.signer} onChange={(e) => update("signer", e.target.value)} list="signers-list" className="w-full px-4 py-2.5 border rounded-lg" /><datalist id="signers-list">{signers.map((signer) => <option key={signer} value={signer} />)}</datalist></div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 border-b pb-1">3. Hiệu lực & Thời gian</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Ngày ban hành</label><DateInput required value={formData.dateStr} onChange={(event) => update("dateStr", event.target.value)} className="w-full px-4 py-2.5 border rounded-lg" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Ngày có hiệu lực</label><DateInput value={formData.effectiveDateStr} onChange={(event) => update("effectiveDateStr", event.target.value)} className="w-full px-4 py-2.5 border rounded-lg" /></div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Trạng thái</label><select value={formData.status} onChange={(e) => update("status", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg bg-white">{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 border-b pb-1">4. Tóm tắt & Toàn văn</h3>
              <div className="space-y-4">
                <div><label className="block text-sm font-medium text-slate-700 mb-1.5">Tóm tắt <span className="text-red-500">*</span></label><textarea required rows={3} value={formData.summary} onChange={(e) => update("summary", e.target.value)} className="w-full px-4 py-2.5 border rounded-lg resize-y" /></div>
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm font-medium text-slate-700">Toàn văn nội dung</label>
                    <div className="flex gap-2">
                      <button type="button" onClick={onOpenCitation} className="text-xs font-semibold text-sky-700 bg-sky-50 px-3 py-1.5 rounded-lg border"><LinkIcon size={14} /> Chèn liên kết</button>
                      {isParsingFile ? <div className="text-xs">AI đang đọc tài liệu...</div> : <label className="text-xs font-semibold text-[var(--color-primary)] bg-blue-50 px-3 py-1.5 rounded-lg border cursor-pointer"><Upload size={14} /> Tải tệp<input type="file" className="hidden" accept=".txt,.pdf,.docx,.doc,.png,.jpg,.jpeg,.gif,.webp" onChange={onFileUpload} /></label>}
                    </div>
                  </div>
                  <div className="bg-blue-50 p-3 rounded-lg border flex gap-2 mb-3"><AlertCircle size={16} /><p className="text-xs text-blue-700">Nội dung toàn văn phục vụ lưu trữ gốc và AI đọc hiểu.</p></div>
                  <textarea rows={8} value={formData.content} onChange={(e) => update("content", e.target.value)} className="w-full px-4 py-3 border rounded-lg resize-y" />
                </div>
              </div>
            </div>
          </form>
        </div>
        <div className="p-4 border-t bg-slate-50 flex justify-end gap-3 shrink-0"><button type="button" onClick={onClose} className="px-5 py-2.5 border rounded-lg">Hủy bỏ</button><button form="add-doc-form" type="submit" className="bg-[var(--color-primary)] text-white px-6 py-2.5 rounded-lg">{editing ? "Cập Nhật Văn Bản" : "Thêm Văn Bản"}</button></div>
      </div>
    </div>
  );
}
