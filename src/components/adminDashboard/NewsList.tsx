import { Edit2, FileText, Trash2 } from 'lucide-react';

export type AdminNewsFilter = 'ALL' | 'TIN_TUC_CHUNG' | 'LINH_VUC_HOAT_DONG' | 'DICH_VU_PHAP_LY' | 'CHUC_MUNG_SINH_NHAT' | 'HOAT_DONG_NOI_BO';

interface NewsListProps {
  news: any[];
  services: any[];
  legalServices: any[];
  canEditContent: boolean;
  filter: AdminNewsFilter;
  subFilter: string;
  onSubFilterChange: (filter: string) => void;
  onEdit: (newsItem: any) => void;
  onDelete: (id: number) => void;
}

export default function NewsList({
  news,
  services,
  legalServices,
  canEditContent,
  filter,
  subFilter,
  onSubFilterChange,
  onEdit,
  onDelete,
}: NewsListProps) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-sm text-gray-600">
                <th className="p-4 font-medium w-24">Hình ảnh</th>
                <th className="p-4 font-medium">Tiêu đề & Mô tả</th>
                <th className="p-4 font-medium w-64">
                  {filter === 'ALL' ? 'Phân loại' : filter === 'TIN_TUC_CHUNG' ? (
                    <select value={subFilter} onChange={(event) => onSubFilterChange(event.target.value)} className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-blue-500 bg-white w-full font-medium">
                      <option value="ALL">Phân loại: TẤT CẢ DỮ LIỆU</option>
                      <option value="TIN TỨC">TIN TỨC</option>
                      <option value="SỰ KIỆN">SỰ KIỆN</option>
                      <option value="THÔNG BÁO">THÔNG BÁO</option>
                      <option value="TRUYỀN THÔNG">TRUYỀN THÔNG</option>
                    </select>
                  ) : filter === 'LINH_VUC_HOAT_DONG' ? (
                    <select value={subFilter} onChange={(event) => onSubFilterChange(event.target.value)} className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-[var(--color-primary)] bg-white w-full font-medium">
                      <option value="ALL">Phân loại: TẤT CẢ DỮ LIỆU</option>
                      {services.map((service) => <option key={service.id} value={service.title}>{service.title}</option>)}
                    </select>
                  ) : (
                    <select value={subFilter} onChange={(event) => onSubFilterChange(event.target.value)} className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-purple-500 bg-white w-full font-medium">
                      <option value="ALL">Phân loại: TẤT CẢ DỮ LIỆU</option>
                      {legalServices.map((service) => <option key={service.id} value={service.title}>{service.title}</option>)}
                    </select>
                  )}
                </th>
                {canEditContent && <th className="p-4 font-medium text-right w-24">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {news.filter((item) => {
                if (filter === 'ALL') return true;
                if (filter === 'TIN_TUC_CHUNG') {
                  if (['Lĩnh vực hoạt động', 'Dịch vụ', 'CHÚC MỪNG SINH NHẬT', 'HOẠT ĐỘNG NỘI BỘ'].includes(item.category || '')) return false;
                  if (subFilter !== 'ALL' && item.category !== subFilter) return false;
                  return true;
                }
                if (filter === 'CHUC_MUNG_SINH_NHAT') return item.category === 'CHÚC MỪNG SINH NHẬT';
                if (filter === 'HOAT_DONG_NOI_BO') return item.category === 'HOẠT ĐỘNG NỘI BỘ';
                if (filter === 'LINH_VUC_HOAT_DONG') {
                  if (item.category !== 'Lĩnh vực hoạt động') return false;
                  if (subFilter !== 'ALL' && item.related_service !== subFilter) return false;
                  return true;
                }
                if (filter === 'DICH_VU_PHAP_LY') {
                  if (item.category !== 'Dịch vụ') return false;
                  if (subFilter !== 'ALL' && item.related_service !== subFilter) return false;
                  return true;
                }
                return true;
              }).map((item) => (
                <tr key={item.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="p-4 align-top">
                    {item.file_url ? <img src={item.file_url} alt={item.title} className="w-16 h-16 object-cover rounded-full border border-gray-200" /> : (
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-gray-400"><FileText size={24} /></div>
                    )}
                  </td>
                  <td className="p-4 align-top">
                    <h4 className="font-bold text-[var(--color-text-dark)] text-sm mb-1 line-clamp-2">{item.title}</h4>
                    <p className="text-xs text-gray-600 line-clamp-2">{item.description}</p>
                  </td>
                  <td className="p-4 align-top">
                    <div className="flex flex-col items-start gap-1">
                      <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-lg font-medium">{item.category || 'TIN TỨC'}</span>
                      {item.related_service && <span className="px-2 py-1 bg-blue-50 text-blue-600 text-xs rounded-lg font-medium truncate max-w-[180px]" title={item.related_service}>🔗 {item.related_service}</span>}
                    </div>
                  </td>
                  {canEditContent && (
                    <td className="p-4 align-top text-right">
                      <div className="flex justify-end items-center gap-2">
                        <button onClick={() => onEdit(item)} className="flex items-center gap-1.5 py-1.5 px-3 bg-[#f5eae1] hover:bg-[#ebd8c8] text-[#8c6239] text-xs font-bold rounded-lg transition-colors"><Edit2 size={13} /> HIỆU CHỈNH</button>
                        <button onClick={() => item.id && onDelete(item.id)} className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors" title="Xóa tin tức"><Trash2 size={13} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {news.length === 0 && <div className="p-8 text-center text-gray-600">Chưa có bài viết nào</div>}
        </div>
    </div>
  );
}