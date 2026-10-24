interface LegalPerformanceReportProps {
  items: any[];
}

export default function LegalPerformanceReport({ items }: LegalPerformanceReportProps) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h4 className="font-bold text-lg text-[var(--color-text-dark)]">Bảng Báo Cáo Hiệu Suất Chi Tiết Dịch Vụ Pháp Lý</h4>
          <p className="text-xs text-gray-500 mt-0.5">Tổng hợp số hồ sơ, hồ sơ đang xử lý và doanh thu đã được ghi nhận</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold text-gray-600 uppercase tracking-wider">
            <tr>
              <th className="px-6 py-3.5">Dịch Vụ Pháp Lý</th>
              <th className="px-6 py-3.5 text-center">Số Vụ Việc / Hồ Sơ</th>
              <th className="px-6 py-3.5 text-center">Đang Tư Vấn</th>
              <th className="px-6 py-3.5 text-right">Doanh Thu Đã Ghi Nhận</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((item, index) => (
              <tr key={index} className="hover:bg-gray-50/80 transition-colors">
                <td className="px-6 py-4 font-semibold text-gray-900 flex items-center gap-2.5"><span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />{item.name}</td>
                <td className="px-6 py-4 text-center font-bold text-gray-800">{item.casesCount}</td>
                <td className="px-6 py-4 text-center"><span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-semibold text-xs rounded-full">{item.activeConsultations} hồ sơ</span></td>
                <td className="px-6 py-4 text-right font-bold text-emerald-600">{(item.revenue / 1000000).toLocaleString()} Tr VNĐ</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}