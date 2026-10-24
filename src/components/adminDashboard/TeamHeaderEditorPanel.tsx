import { Edit2 } from 'lucide-react';

interface TeamHeaderSettings {
  team_subtitle: string;
  team_title: string;
  team_description: string;
}

interface TeamHeaderEditorPanelProps {
  isEditing: boolean;
  settings: TeamHeaderSettings;
  isSaving: boolean;
  onToggle: () => void;
  onSettingsChange: (settings: TeamHeaderSettings) => void;
  onSave: () => void | Promise<void>;
}

export default function TeamHeaderEditorPanel({ isEditing, settings, isSaving, onToggle, onSettingsChange, onSave }: TeamHeaderEditorPanelProps) {
  return (
    <div className="bg-amber-50/40 border border-amber-200/50 p-5 rounded-2xl">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Edit2 className="text-amber-700" size={16} />
          <div>
            <h4 className="font-bold text-slate-800 text-sm">Chỉnh sửa tiêu đề & Mô tả phần Đội Ngũ</h4>
            <p className="text-xs text-slate-500">Cập nhật subtitle, title (dùng **để tô vàng**) và mô tả hiển thị ở trang chủ</p>
          </div>
        </div>
        <button type="button" onClick={onToggle} className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-xs rounded-lg transition-colors">{isEditing ? 'Thu gọn' : 'Chỉnh sửa'}</button>
      </div>
      {isEditing && (
        <div className="mt-4 space-y-4 bg-white p-5 rounded-xl border border-amber-100 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Subtitle (Tiêu đề nhỏ)</label>
              <input type="text" value={settings.team_subtitle} onChange={(event) => onSettingsChange({ ...settings, team_subtitle: event.target.value })} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Title (Tiêu đề chính - Dùng **để tô vàng)</label>
              <input type="text" value={settings.team_title} onChange={(event) => onSettingsChange({ ...settings, team_title: event.target.value })} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800" placeholder="Đội Ngũ **Luật Sư Cộng Sự** Cấp Cao" />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Description (Mô tả chi tiết)</label>
            <textarea value={settings.team_description} onChange={(event) => onSettingsChange({ ...settings, team_description: event.target.value })} rows={3} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" disabled={isSaving} onClick={onSave} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5">{isSaving ? 'Đang lưu...' : 'Lưu tiêu đề'}</button>
          </div>
        </div>
      )}
    </div>
  );
}