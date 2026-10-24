import { CheckCircle2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';

type ChartType = 'area' | 'line' | 'bar';

interface WebsiteTrafficChartProps {
  data: any[];
  chartType: ChartType;
  onChartTypeChange: (chartType: ChartType) => void;
}

export default function WebsiteTrafficChart({ data, chartType, onChartTypeChange }: WebsiteTrafficChartProps) {
  return (
    <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h4 className="font-bold text-lg text-[var(--color-text-dark)] flex items-center gap-2"><CheckCircle2 size={14} /> Chưa có dữ liệu chuyển đổi Lưu Lượng Khách Hàng Truy Cập Website Hàng Ngày</h4>
          <p className="text-xs text-gray-500 mt-0.5">Theo dõi số lượt xem trang, khách truy cập độc nhất và lượt gửi yêu cầu tư vấn</p>
        </div>
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs font-medium">
          {([['area', 'Biểu đồ Miền'], ['line', 'Biểu đồ Đường'], ['bar', 'Biểu đồ Cột']] as const).map(([type, label]) => (
            <button key={type} type="button" onClick={() => onChartTypeChange(type)} className={`px-2.5 py-1 rounded transition-all cursor-pointer ${chartType === type ? 'bg-white text-gray-900 shadow-xs font-bold' : 'text-gray-500'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart data={data}>
              <defs>
                <linearGradient id="colorPageViews" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} /><stop offset="95%" stopColor="#3b82f6" stopOpacity={0} /></linearGradient>
                <linearGradient id="colorVisitors" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10b981" stopOpacity={0.4} /><stop offset="95%" stopColor="#10b981" stopOpacity={0} /></linearGradient>
                <linearGradient id="colorChats" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} /><stop offset="95%" stopColor="#f43f5e" stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickMargin={8} minTickGap={20} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <RechartsTooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} labelStyle={{ fontWeight: 'bold', color: '#1e293b' }} />
              <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
              <Area type="monotone" name="Lượt xem trang (Page Views)" dataKey="page_views" stroke="#3b82f6" strokeWidth={2.5} fillOpacity={1} fill="url(#colorPageViews)" />
              <Area type="monotone" name="Khách truy cập độc nhất (Visitors)" dataKey="visitors" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorVisitors)" />
              <Area type="monotone" name="Yêu cầu tư vấn (Chats)" dataKey="chats" stroke="#f43f5e" strokeWidth={2.5} fillOpacity={1} fill="url(#colorChats)" />
            </AreaChart>
          ) : chartType === 'line' ? (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickMargin={8} minTickGap={20} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <RechartsTooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
              <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
              <Line type="monotone" name="Lượt xem trang (Page Views)" dataKey="page_views" stroke="#3b82f6" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
              <Line type="monotone" name="Khách truy cập độc nhất (Visitors)" dataKey="visitors" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
              <Line type="monotone" name="Yêu cầu tư vấn (Chats)" dataKey="chats" stroke="#f43f5e" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
            </LineChart>
          ) : (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickMargin={8} minTickGap={20} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <RechartsTooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
              <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
              <Bar name="Lượt xem trang" dataKey="page_views" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar name="Khách truy cập" dataKey="visitors" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar name="Yêu cầu tư vấn" dataKey="chats" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}