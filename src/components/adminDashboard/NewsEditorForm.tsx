import { AlignLeft, FileText, Save, Trash2, Type } from 'lucide-react';

interface NewsEditorFormProps {
  isAdding: boolean;
  editingNews: any;
  services: any[];
  legalServices: any[];
  onNewsChange: (newsItem: any) => void;
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onCancel: () => void;
}

export default function NewsEditorForm({
  isAdding,
  editingNews,
  services,
  legalServices,
  onNewsChange,
  onFileUpload,
  onSubmit,
  onCancel,
}: NewsEditorFormProps) {
  return (
    <form onSubmit={onSubmit} className="bg-white p-6 rounded-lg shadow-md space-y-4">
      <div className="flex items-center justify-between border-b pb-3 mb-2">
        <h4 className="font-bold text-lg">{isAdding ? 'Thêm bài viết mới' : 'Chỉnh sửa bài viết'}</h4>
        <div className="flex gap-2">
          <button type="button" onClick={() => onNewsChange({
            ...editingNews,
            title: '🎂 CHÚC MỪNG SINH NHẬT THÀNH VIÊN ÁNH DƯƠNG LAW',
            category: 'CHÚC MỪNG SINH NHẬT',
            description: 'Công ty Luật TNHH Ánh Dương xin gửi lời chúc mừng sinh nhật chân thành và ấm áp nhất đến thành viên thân yêu!',
            content: '🎉 Nhân dịp sinh nhật, Đại gia đình Ánh Dương Law xin kính chúc Anh/Chị tuổi mới thật nhiều Sức khỏe - Hạnh phúc - Thành công rực rỡ và luôn giữ vững ngọn lửa nhiệt huyết với nghề Luật!\n\nCảm ơn Anh/Chị đã luôn đồng hành, cống hiến và gắn bó cùng sự phát triển vững mạnh của Công ty. Chúc Anh/Chị có một ngày sinh nhật thật ý nghĩa bên gia đình, đồng nghiệp và người thân!',
            icon: 'Heart',
            file_url: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?q=80&w=1000&auto=format&fit=crop',
            file_name: 'sinhnhat.jpg',
          })} className="px-3 py-1.5 bg-pink-50 text-pink-700 hover:bg-pink-100 rounded-lg text-xs font-bold border border-pink-200 flex items-center gap-1 transition-colors cursor-pointer">
            🎂 Mẫu Bài Đăng Sinh Nhật
          </button>
          <button type="button" onClick={() => onNewsChange({
            ...editingNews,
            title: '📸 HOẠT ĐỘNG NỘI BỘ & TEAM BUILDING ÁNH DƯƠNG LAW',
            category: 'HOẠT ĐỘNG NỘI BỘ',
            description: 'Cùng nhìn lại những khoảnh khắc đáng nhớ và không khí sôi nổi trong chuỗi hoạt động nội bộ vừa qua.',
            content: '📸 Nhằm gắn kết tinh thần đồng đội và tái tạo năng lượng làm việc, Ánh Dương Law đã tổ chức thành công chương trình Hoạt động Nội bộ & Team Building.\n\nSự kiện diễn ra tràn ngập tiếng cười, tinh thần đoàn kết và sự sáng tạo nhiệt huyết của toàn thể Luật sư, Chuyên viên và Chuyên gia. Đây là dịp để tất cả thành viên hiểu nhau hơn và cùng hướng tới những mục tiêu bứt phá tiếp theo!',
            icon: 'Users',
            file_url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=1000&auto=format&fit=crop',
            file_name: 'teambuilding.jpg',
          })} className="px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer">
            📸 Mẫu Hoạt Động Nội Bộ
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="news-title" className="block text-sm font-medium text-gray-700 mb-1">Tiêu đề bài viết</label>
          <div className="relative">
            <Type className="absolute left-3 top-3 text-gray-400" size={18} />
            <input id="news-title" type="text" required value={editingNews?.title || ''} onChange={(event) => onNewsChange({ ...editingNews, title: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" />
          </div>
        </div>
        <div>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <label htmlFor="news-category" className="block text-sm font-medium text-gray-700 mb-1">Danh mục chung</label>
              <select id="news-category" value={editingNews?.category || 'TIN TỨC'} onChange={(event) => onNewsChange({ ...editingNews, category: event.target.value, related_service: '' })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none font-medium text-sm">
                <option value="TIN TỨC">TIN TỨC</option>
                <option value="SỰ KIỆN">SỰ KIỆN</option>
                <option value="THÔNG BÁO">THÔNG BÁO</option>
                <option value="TRUYỀN THÔNG">TRUYỀN THÔNG</option>
                <option value="CHÚC MỪNG SINH NHẬT">🎂 CHÚC MỪNG SINH NHẬT</option>
                <option value="HOẠT ĐỘNG NỘI BỘ">📸 HOẠT ĐỘNG NỘI BỘ</option>
                <option value="Lĩnh vực hoạt động">Lĩnh vực hoạt động</option>
                <option value="Dịch vụ">Dịch vụ</option>
              </select>
            </div>
            {(editingNews?.category === 'Lĩnh vực hoạt động' || editingNews?.category === 'Dịch vụ') && (
              <div className="flex-1">
                <label htmlFor="news-related-service" className="block text-sm font-medium text-gray-700 mb-1">Chi tiết {editingNews?.category?.toLowerCase()}</label>
                <select id="news-related-service" value={editingNews?.related_service || ''} onChange={(event) => onNewsChange({ ...editingNews, related_service: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none">
                  <option value="">-- Chọn nội dung --</option>
                  {editingNews?.category === 'Lĩnh vực hoạt động' && services.map((service) => <option key={`service-${service.id}`} value={service.title}>{service.title}</option>)}
                  {editingNews?.category === 'Dịch vụ' && legalServices.map((service) => <option key={`legal-${service.id}`} value={service.title}>{service.title}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="news-icon" className="block text-sm font-medium text-gray-700 mb-1">Icon (Lucide Name)</label>
          <select id="news-icon" value={editingNews?.icon || 'FileText'} onChange={(event) => onNewsChange({ ...editingNews, icon: event.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none">
            <option value="FileText">FileText (Tin tức)</option>
            <option value="BookOpen">BookOpen (Tài liệu)</option>
            <option value="MessageCircle">MessageCircle (Tư vấn)</option>
            <option value="Megaphone">Megaphone (Thông báo)</option>
            <option value="Radio">Radio (Truyền thông)</option>
            <option value="Calendar">Calendar (Sự kiện)</option>
            <option value="Award">Award (Thành tựu)</option>
            <option value="Star">Star (Nổi bật)</option>
            <option value="Globe">Globe (Quốc tế/Du lịch)</option>
            <option value="Briefcase">Briefcase (Công việc)</option>
            <option value="Users">Users (Nhân sự/Nội bộ)</option>
            <option value="Building2">Building2 (Doanh nghiệp)</option>
            <option value="Leaf">Leaf (Môi trường)</option>
            <option value="Gavel">Gavel (Pháp lý)</option>
            <option value="Shield">Shield (Bảo mật)</option>
            <option value="Heart">Heart (Sinh nhật/Đời sống)</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="news-description" className="block text-sm font-medium text-gray-700 mb-1">Mô tả ngắn</label>
        <div className="relative">
          <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
          <textarea id="news-description" required rows={2} value={editingNews?.description || ''} onChange={(event) => onNewsChange({ ...editingNews, description: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" />
        </div>
      </div>
      <div>
        <label htmlFor="news-content" className="block text-sm font-medium text-gray-700 mb-1">Nội dung chi tiết</label>
        <div className="relative">
          <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
          <textarea id="news-content" rows={5} value={editingNews?.content || ''} onChange={(event) => onNewsChange({ ...editingNews, content: event.target.value })} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none" placeholder="Nhập nội dung chi tiết bài viết..." />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="news-image" className="block text-sm font-medium text-gray-700 mb-1">Hình ảnh đính kèm / Đại diện</label>
          <div className="space-y-2">
            <input id="news-image" type="file" onChange={onFileUpload} accept="image/*" className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-[var(--color-primary)] file:text-white hover:file:bg-[var(--color-primary-light)]" />
            {editingNews?.file_url && (
              <div className="mt-2">
                <img src={editingNews.file_url} alt="Preview" className="h-20 w-auto rounded-lg object-cover" />
                <div className="text-sm text-gray-600 flex items-center gap-2 mt-1">
                  <span>File hiện tại: <strong>{editingNews.file_name}</strong></span>
                  <button type="button" onClick={() => onNewsChange({ ...editingNews, file_url: '', file_name: '' })} className="text-red-500 hover:text-red-700"><Trash2 size={14} /></button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="news-video-url" className="block text-sm font-medium text-gray-700 mb-1">Video đính kèm (URL YouTube / MP4)</label>
          <input id="news-video-url" type="text" value={editingNews?.video_url || ''} onChange={(event) => onNewsChange({ ...editingNews, video_url: event.target.value })} placeholder="Ví dụ: https://www.youtube.com/watch?v=... hoặc link video MP4" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm" />
          <span className="text-xs text-gray-400 mt-1 block">Tùy chọn: Nhập liên kết video cho bài chúc mừng sinh nhật hoặc hoạt động nội bộ</span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold text-sm text-slate-800">SEO bài viết</p>
            <p className="text-xs text-slate-500">Slug, tiêu đề và mô tả dùng cho search/social preview.</p>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600">Tối ưu index</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="news-seo-slug" className="block text-xs font-semibold text-slate-700 mb-1">Slug</label>
            <input id="news-seo-slug" type="text" value={editingNews?.seo_slug || ''} onChange={(event) => onNewsChange({ ...editingNews, seo_slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') })} placeholder="slug-bai-viet" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label htmlFor="news-og-image" className="block text-xs font-semibold text-slate-700 mb-1">OG image</label>
            <input id="news-og-image" type="text" value={editingNews?.og_image || editingNews?.file_url || ''} onChange={(event) => onNewsChange({ ...editingNews, og_image: event.target.value })} placeholder="https://.../image.jpg" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label htmlFor="news-seo-title" className="block text-xs font-semibold text-slate-700 mb-1">SEO title</label>
            <input id="news-seo-title" type="text" maxLength={70} value={editingNews?.seo_title || ''} onChange={(event) => onNewsChange({ ...editingNews, seo_title: event.target.value })} placeholder="Tối đa 60-70 ký tự" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label htmlFor="news-seo-description" className="block text-xs font-semibold text-slate-700 mb-1">SEO description</label>
            <textarea id="news-seo-description" rows={2} maxLength={170} value={editingNews?.seo_description || ''} onChange={(event) => onNewsChange({ ...editingNews, seo_description: event.target.value })} placeholder="Tóm tắt hấp dẫn, mục tiêu 140-160 ký tự" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">Hủy bỏ</button>
        <button type="submit" className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors">
          <Save size={18} /> Lưu thay đổi
        </button>
      </div>
    </form>
  );
}