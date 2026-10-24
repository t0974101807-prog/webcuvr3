import { Edit2, Plus, Save, Trash2 } from 'lucide-react';

interface ClientTestimonialsTabProps {
  isAdding: boolean;
  setIsAdding: (isAdding: boolean) => void;
  editingTestimonial: any;
  setEditingTestimonial: (testimonial: any) => void;
  canEditContent: boolean;
  testimonials: any[];
  testimonialSourceFilter: 'all' | 'internal' | 'web';
  setTestimonialSourceFilter: (filter: 'all' | 'internal' | 'web') => void;
  onSaveTestimonial: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onModerateTestimonial: (testimonial: any, approved: boolean) => void;
  onDeleteTestimonial: (id: number) => void;
}

export default function ClientTestimonialsTab({
  isAdding,
  setIsAdding,
  editingTestimonial,
  setEditingTestimonial,
  canEditContent,
  testimonials,
  testimonialSourceFilter,
  setTestimonialSourceFilter,
  onSaveTestimonial,
  onModerateTestimonial,
  onDeleteTestimonial,
}: ClientTestimonialsTabProps) {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <h3 className="text-xl font-bold text-slate-900 font-serif">Quản lý đánh giá</h3>
          <p className="text-slate-500 text-xs mt-1 font-medium font-sans">Tách riêng nội dung do nội bộ đăng và phản hồi gửi trực tiếp từ website để kiểm duyệt minh bạch.</p>
        </div>
        {!isAdding && !editingTestimonial && canEditContent && (
          <button
            onClick={() => {
              setIsAdding(true);
              setEditingTestimonial({ id: 0, name: '', role: '', company: '', rating: 5, content: '', avatar: '' });
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold shadow-sm shrink-0 self-start sm:self-center"
          >
            <Plus size={16} /> Đăng nhận xét mới
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
        {[
          ['all', 'Tất cả đánh giá'],
          ['internal', 'Nội bộ tự đăng'],
          ['web', 'Gửi từ website'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTestimonialSourceFilter(value as 'all' | 'internal' | 'web')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border transition-colors ${testimonialSourceFilter === value ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}`}
          >
            {label} <span className="ml-1 opacity-70">({value === 'all' ? testimonials.length : testimonials.filter(item => (item.source_type || 'internal') === value).length})</span>
          </button>
        ))}
      </div>

      {isAdding || editingTestimonial ? (
        <form onSubmit={onSaveTestimonial} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h4 className="font-bold text-slate-800 text-lg mb-4">{editingTestimonial?.id ? 'Hiệu chỉnh đánh giá' : 'Thêm nhận xét / đánh giá mới'}</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tên khách hàng / Đối tác</label>
              <input type="text" required value={editingTestimonial?.name || ''} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, name: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" placeholder="Ví dụ: Ông Lê Ánh Dương..." />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chức vụ / Vị trí</label>
              <input type="text" required value={editingTestimonial?.role || ''} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, role: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" placeholder="Ví dụ: Giám đốc Điều hành..." />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tên công ty / Doanh nghiệp</label>
              <input type="text" value={editingTestimonial?.company || ''} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, company: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" placeholder="Ví dụ: Công ty TNHH Ánh Dương (không bắt buộc)..." />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Đánh giá xếp hạng (Số sao)</label>
              <select value={editingTestimonial?.rating || 5} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, rating: Number(event.target.value) })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm">
                <option value="5">⭐⭐⭐⭐⭐ (5 sao)</option>
                <option value="4">⭐⭐⭐⭐ (4 sao)</option>
                <option value="3">⭐⭐⭐ (3 sao)</option>
                <option value="2">⭐⭐ (2 sao)</option>
                <option value="1">⭐ (1 sao)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Ảnh đại diện / Logo doanh nghiệp (URL)</label>
              <input type="text" value={editingTestimonial?.avatar || ''} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, avatar: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" placeholder="Ví dụ: https://images.unsplash.com/... hoặc để trống để sử dụng avatar mặc định" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung đánh giá, chia sẻ</label>
            <textarea required rows={4} value={editingTestimonial?.content || ''} onChange={(event) => setEditingTestimonial({ ...editingTestimonial, content: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" placeholder="Nhập nội dung chia sẻ thực tế từ khách hàng..." />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button type="button" onClick={() => { setEditingTestimonial(null); setIsAdding(false); }} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-sm font-semibold">Hủy bỏ</button>
            <button type="submit" className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold">
              <Save size={16} /> Lưu thay đổi
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {testimonials.filter(testimonial => testimonialSourceFilter === 'all' || (testimonial.source_type || 'internal') === testimonialSourceFilter).map((testimonial) => (
            <div key={testimonial.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-2 right-4 text-slate-100 pointer-events-none font-serif text-8xl font-bold">“</div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-2">
                  <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${testimonial.source_type === 'web' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'}`}>{testimonial.source_type === 'web' ? 'Gửi từ website' : 'Nội bộ tự đăng'}</span>
                  <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${testimonial.is_approved ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{testimonial.is_approved ? 'Đã duyệt công khai' : 'Chờ duyệt'}</span>
                  <span className="text-[10px] text-slate-400">ID #{testimonial.id}</span>
                </div>
                <div className="flex gap-0.5 text-amber-400 mb-3">
                  {Array.from({ length: Number(testimonial.rating || 5) }).map((_, index) => <span key={index} className="text-sm">★</span>)}
                </div>
                <p className="text-slate-600 text-xs italic leading-relaxed mb-4 line-clamp-4">"{testimonial.content}"</p>
                <div className="flex items-center gap-3">
                  <img src={testimonial.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=60&w=150&auto=format&fit=crop'} alt={testimonial.name} className="w-10 h-10 object-cover rounded-full border border-slate-100" />
                  <div>
                    <h5 className="font-bold text-xs text-slate-800">{testimonial.name}</h5>
                    <p className="text-[10px] text-slate-500 font-medium">{testimonial.role} {testimonial.company ? `• ${testimonial.company}` : ''}</p>
                  </div>
                </div>
              </div>
              {canEditContent && (
                <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full relative z-10">
                  {!testimonial.is_approved && <button onClick={() => onModerateTestimonial(testimonial, true)} className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-xl transition-colors">Duyệt</button>}
                  {Boolean(testimonial.is_approved) && <button onClick={() => onModerateTestimonial(testimonial, false)} className="px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-bold rounded-xl transition-colors">Ẩn</button>}
                  <button onClick={() => setEditingTestimonial(testimonial)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#f5eae1] hover:bg-[#ebd8c8] text-[#8c6239] text-xs font-bold rounded-xl transition-colors"><Edit2 size={13} /> HIỆU CHỈNH</button>
                  <button onClick={() => onDeleteTestimonial(testimonial.id)} className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors" title="Xóa nhận xét"><Trash2 size={15} /></button>
                </div>
              )}
            </div>
          ))}
          {testimonials.length === 0 && (
            <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
              Chưa có nhận xét hay đánh giá nào từ khách hàng được đăng tải.
            </div>
          )}
        </div>
      )}
    </div>
  );
}