import { Save } from 'lucide-react';

interface TeamEditorFormProps {
  member: any;
  systemTitles: string[];
  onMemberChange: (member: any) => void;
  onImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onCancel: () => void;
}

export default function TeamEditorForm({ member, systemTitles, onMemberChange, onImageUpload, onSubmit, onCancel }: TeamEditorFormProps) {
  return (
    <form onSubmit={onSubmit} className="bg-white p-8 rounded-2xl border border-gray-150 shadow-sm space-y-6 max-w-4xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">HỌ VÀ TÊN LUẬT SƯ</label>
          <input type="text" required placeholder="VD: Luật sư Lê Ánh Dương" value={member?.name || ''} onChange={(event) => onMemberChange({ ...member, name: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800" />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">CHỨC VỤ / HỌC VỊ</label>
          <select required value={member?.title || ''} onChange={(event) => onMemberChange({ ...member, title: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-850 bg-white">
            <option value="">Chọn chức vụ hệ thống...</option>
            {systemTitles.map((title, index) => <option key={index} value={title}>{title}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">EMAIL LIÊN HỆ</label>
          <input type="email" placeholder="VD: duong.le@anhduonglaw.vn" value={member?.email || ''} onChange={(event) => onMemberChange({ ...member, email: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800" />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">SỐ ĐIỆN THOẠI DI ĐỘNG</label>
          <input type="text" placeholder="VD: 0988.123.456" value={member?.phone || ''} onChange={(event) => onMemberChange({ ...member, phone: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800" />
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">ĐƯỜNG DẪN ẢNH CHÂN DUNG CHUYÊN NGHIỆP</label>
        <div className="space-y-3">
          <input type="text" required value={member?.image || ''} onChange={(event) => onMemberChange({ ...member, image: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800" placeholder="https://... hoặc tải ảnh lên" />
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-medium">Hoặc tải tệp lên từ thiết bị:</span>
            <label className="cursor-pointer px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors border border-gray-200">
              <span>Chọn tệp ảnh</span><input type="file" accept="image/*" onChange={onImageUpload} className="hidden" />
            </label>
          </div>
          {member?.image && <div className="mt-3 flex items-center gap-4 bg-slate-50 p-3 rounded-xl border border-gray-150 w-fit"><div className="w-16 h-16 rounded-full overflow-hidden border border-gray-200 shrink-0"><img src={member.image} alt="Preview" className="w-full h-full object-cover" /></div><div><span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">✔ Đã liên kết ảnh</span><p className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs">{member.image}</p></div></div>}
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">MÔ TẢ TIỂU SỬ TÓM TẮT</label>
        <textarea value={member?.description || ''} onChange={(event) => onMemberChange({ ...member, description: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800 min-h-[100px]" placeholder="Nhập châm ngôn hoặc tóm tắt tiểu sử luật sư..." />
      </div>
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">CHUYÊN MÔN CHÍNH (PHÂN TÁCH BẰNG DẤU PHẨY)</label>
        <input type="text" placeholder="VD: Tư vấn M&A, Đầu tư nước ngoài (FDI), Bản quyền công nghệ" value={member?.specialties || ''} onChange={(event) => onMemberChange({ ...member, specialties: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800" />
      </div>
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">HỌC VỊ & BẰNG CẤP DANH GIÁ (MỖI DÒNG MỘT VĂN BẰNG)</label>
        <textarea value={member?.degrees || ''} onChange={(event) => onMemberChange({ ...member, degrees: event.target.value })} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent outline-none text-sm text-slate-800 min-h-[100px]" placeholder="VD: Thạc sĩ Luật chuyên ngành Luật Kinh tế quốc tế - Đại học Paris 1 Panthéon-Sorbonne (Pháp)&#10;Cử nhân Luật chất lượng cao - Đại học Luật Hà Nội" />
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
        <button type="button" onClick={onCancel} className="px-5 py-2.5 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors font-medium">Đóng</button>
        <button type="submit" className="flex items-center gap-2 px-8 py-2.5 bg-[#c2a278]/25 hover:bg-[#c2a278]/40 text-[#5c4018] font-bold rounded-xl shadow-sm transition-colors text-sm"><Save size={16} /> LƯU THÔNG TIN</button>
      </div>
    </form>
  );
}