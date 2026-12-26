import { AlignLeft, Edit2, FileText, Plus, Save, Trash2, Type } from 'lucide-react';

interface ServicesTabProps {
  services: any[];
  isAdding: boolean;
  editingService: any;
  canEditContent: boolean;
  setIsAdding: (value: boolean) => void;
  setEditingService: (service: any) => void;
  onSave: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onDelete: (id: number) => void;
}

export default function ServicesTab({
  services,
  isAdding,
  editingService,
  canEditContent,
  setIsAdding,
  setEditingService,
  onSave,
  onFileUpload,
  onDelete,
}: ServicesTabProps) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold text-[var(--color-text-dark)]">Danh sách lĩnh vực hoạt động</h3>
        {!isAdding && !editingService && canEditContent && (
          <button onClick={() => { setEditingService({ id: 0, title: '', description: '', icon: 'Leaf' }); setIsAdding(true); }} className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors">
            <Plus size={18} /> Thêm mới
          </button>
        )}
      </div>

      {(isAdding || editingService) ? (
        <form onSubmit={onSave} className="bg-white p-6 rounded-lg shadow-md space-y-4">
          <h4 className="font-bold text-lg mb-4">{isAdding ? 'Thêm lĩnh vực mới' : 'Chỉnh sửa lĩnh vực'}</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên lĩnh vực</label>
              <div className="relative">
                <Type className="absolute left-3 top-3 text-gray-400" size={18} />
                <input type="text" required value={editingService?.title || ''} onChange={(event) => setEditingService({ ...editingService, title: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Icon (Lucide Name)</label>
              <select value={editingService?.icon || 'Leaf'} onChange={(event) => setEditingService({ ...editingService, icon: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none">
                <option value="Leaf">Leaf (Môi trường/ATTP)</option>
                <option value="Globe">Globe (Du lịch/Đầu tư)</option>
                <option value="Building2">Building2 (BĐS/Doanh nghiệp)</option>
                <option value="Briefcase">Briefcase (Lao động/Kinh doanh)</option>
                <option value="Gavel">Gavel (Tranh tụng/Hình sự)</option>
                <option value="Scale">Scale (Sở hữu trí tuệ/Khác)</option>
                <option value="Shield">Shield (Bảo mật)</option>
                <option value="Users">Users (Nhân sự/Dân sự)</option>
                <option value="Heart">Heart (Hôn nhân gia đình)</option>
                <option value="FileText">FileText (Hợp đồng/Hành chính)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả ngắn</label>
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
              <textarea required rows={2} value={editingService?.description || ''} onChange={(event) => setEditingService({ ...editingService, description: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nội dung chi tiết</label>
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
              <textarea rows={5} value={editingService?.content || ''} onChange={(event) => setEditingService({ ...editingService, content: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" placeholder="Nhập nội dung chi tiết bài viết..." />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tài liệu đính kèm</label>
            <div className="space-y-2">
              <input type="file" onChange={onFileUpload} className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-[var(--color-primary)] file:text-white hover:file:bg-[var(--color-primary-light)]" />
              {editingService?.file_name && (
                <div className="text-sm text-gray-600 flex items-center gap-2">
                  <span>File hiện tại: <strong>{editingService.file_name}</strong></span>
                  <button type="button" onClick={() => setEditingService({ ...editingService, file_url: '', file_name: '' })} className="text-red-500 hover:text-red-700"><Trash2 size={14} /></button>
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => { setEditingService(null); setIsAdding(false); }} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">Hủy bỏ</button>
            <button type="submit" className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"><Save size={18} /> Lưu thay đổi</button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((service) => (
            <div key={service.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2 text-[var(--color-primary)]"><span className="font-bold">{service.icon}</span></div>
                <h4 className="font-bold text-[var(--color-text-dark)] mb-2">{service.title}</h4>
                <p className="text-sm text-gray-600 line-clamp-2 mb-2">{service.description}</p>
                {service.file_name && <div className="flex items-center gap-2 text-xs text-blue-600 bg-blue-50 p-2 rounded-lg mt-auto"><FileText size={14} /><span className="truncate max-w-[200px]">{service.file_name}</span></div>}
              </div>
              {canEditContent && (
                <div className="border-t border-gray-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                  <button onClick={() => setEditingService(service)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"><Edit2 size={13} /> HIỆU CHỈNH</button>
                  <button onClick={() => service.id && onDelete(service.id)} className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors" title="Xóa lĩnh vực"><Trash2 size={15} /></button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}