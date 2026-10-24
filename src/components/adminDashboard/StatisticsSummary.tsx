import { Award, CheckCircle2, Eye, MessageSquare, Scale, TrendingUp, UserPlus } from 'lucide-react';

interface StatisticsSummaryProps {
  chartData: any[];
  legalPerformance: any[];
}

export default function StatisticsSummary({ chartData, legalPerformance }: StatisticsSummaryProps) {
  const visitors = chartData.reduce((total, item) => total + (item.visitors || 0), 0);
  const pageViews = chartData.reduce((total, item) => total + (item.page_views || 0), 0);
  const chats = chartData.reduce((total, item) => total + (item.chats || 0), 0);
  const averagePageViews = chartData.length > 0 ? Math.round(pageViews / chartData.length) : 0;
  const totalRevenue = legalPerformance.reduce((total, item) => total + (item.revenue || 0), 0);
  const totalCases = legalPerformance.reduce((total, item) => total + (item.casesCount || 0), 0);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
        <div className="flex items-center justify-between mb-2"><span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Khách truy cập (Visitors)</span><div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg"><UserPlus size={18} /></div></div>
        <div className="text-3xl font-extrabold text-gray-900">{chartData.length > 0 ? visitors.toLocaleString() : 0}</div>
        <div className="text-xs text-emerald-600 font-medium mt-2 flex items-center gap-1"><TrendingUp size={14} /> Chưa có dữ liệu đối chiếu</div>
        <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500" />
      </div>
      <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
        <div className="flex items-center justify-between mb-2"><span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Lượt xem trang (Page Views)</span><div className="p-2 bg-blue-50 text-blue-600 rounded-lg"><Eye size={18} /></div></div>
        <div className="text-3xl font-extrabold text-gray-900">{chartData.length > 0 ? pageViews.toLocaleString() : 0}</div>
        <div className="text-xs text-blue-600 font-medium mt-2 flex items-center gap-1"><TrendingUp size={14} /> Trung bình {averagePageViews} lượt/ngày</div>
        <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500" />
      </div>
      <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
        <div className="flex items-center justify-between mb-2"><span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Yêu cầu tư vấn (Chats)</span><div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><MessageSquare size={18} /></div></div>
        <div className="text-3xl font-extrabold text-indigo-600">{chartData.length > 0 ? chats.toLocaleString() : 0}</div>
        <div className="text-xs text-indigo-600 font-medium mt-2 flex items-center gap-1"><CheckCircle2 size={14} /> Số liệu ghi nhận theo ngày</div>
        <div className="absolute top-0 right-0 w-1.5 h-full bg-indigo-500" />
      </div>
      <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
        <div className="flex items-center justify-between mb-2"><span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Doanh thu Dịch vụ Pháp lý</span><div className="p-2 bg-amber-50 text-amber-600 rounded-lg"><Scale size={18} /></div></div>
        <div className="text-2xl font-extrabold text-gray-900">{(totalRevenue / 1000000000).toFixed(2)} Tỷ VNĐ</div>
        <div className="text-xs text-amber-600 font-medium mt-2 flex items-center gap-1"><Award size={14} /> {totalCases} Vụ việc / Hồ sơ</div>
        <div className="absolute top-0 right-0 w-1.5 h-full bg-amber-500" />
      </div>
    </div>
  );
}