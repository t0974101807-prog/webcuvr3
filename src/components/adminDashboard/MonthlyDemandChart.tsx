import { Calendar } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';

interface MonthlyDemandChartProps {
  data: any[];
}

export default function MonthlyDemandChart({ data }: MonthlyDemandChartProps) {
  return (
    <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h4 className="font-bold text-lg text-[var(--color-text-dark)] flex items-center gap-2"><Calendar className="text-[var(--color-primary)]" size={20} />Xu Hướng Nhu Cầu Tư Vấn Theo Tháng</h4>
          <p className="text-xs text-gray-500 mt-0.5">Thống kê sự tăng trưởng lượt đăng ký tư vấn từng nhóm dịch vụ pháp lý qua các tháng</p>
        </div>
      </div>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <RechartsTooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
            <Legend wrapperStyle={{ paddingTop: '15px', fontSize: '12px' }} />
            <Bar name="Tranh tụng" dataKey="Tranh tụng" fill="#a855f7" stackId="a" />
            <Bar name="Tư vấn Pháp luật" dataKey="Tư vấn Pháp luật" fill="#3b82f6" stackId="a" />
            <Bar name="Đại diện Ngoài tố tụng" dataKey="Đại diện Ngoài tố tụng" fill="#06b6d4" stackId="a" />
            <Bar name="Pháp chế & Nội bộ" dataKey="Pháp chế & Nội bộ" fill="#10b981" stackId="a" />
            <Bar name="Trọng tài & Hòa giải" dataKey="Trọng tài & Hòa giải" fill="#f59e0b" stackId="a" radius={[6, 6, 0, 0]} />
            <Bar name="Chưa phân loại" dataKey="Chưa phân loại" fill="#94a3b8" stackId="a" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}