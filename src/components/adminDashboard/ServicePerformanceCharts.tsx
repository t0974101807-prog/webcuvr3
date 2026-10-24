import { Briefcase, Scale } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';

type ServiceChartMetric = 'cases' | 'revenue' | 'conversion';

interface ServicePerformanceChartsProps {
  legalPerformance: any[];
  metric: ServiceChartMetric;
  onMetricChange: (metric: ServiceChartMetric) => void;
}

export default function ServicePerformanceCharts({ legalPerformance, metric, onMetricChange }: ServicePerformanceChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h4 className="font-bold text-lg text-[var(--color-text-dark)] flex items-center gap-2"><Briefcase className="text-[var(--color-primary)]" size={20} />Đánh Giá Hiệu Suất Các Dịch Vụ Pháp Lý</h4>
            <p className="text-xs text-gray-500 mt-0.5">So sánh khối lượng hồ sơ và doanh thu đã được ghi nhận</p>
          </div>
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs font-medium">
            <button type="button" onClick={() => onMetricChange('cases')} className={`px-2.5 py-1 rounded transition-all cursor-pointer ${metric === 'cases' ? 'bg-white text-gray-900 shadow-xs font-bold' : 'text-gray-500'}`}>Số vụ việc</button>
            <button type="button" onClick={() => onMetricChange('revenue')} className={`px-2.5 py-1 rounded transition-all cursor-pointer ${metric === 'revenue' ? 'bg-white text-gray-900 shadow-xs font-bold' : 'text-gray-500'}`}>Doanh thu (Tr VNĐ)</button>
          </div>
        </div>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={legalPerformance.map((item: any) => ({ ...item, revenueInMillions: Math.round(item.revenue / 1000000) }))} margin={{ top: 10, right: 10, left: 10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <RechartsTooltip formatter={(value: any, name: any) => name.includes('Doanh thu') ? [`${value.toLocaleString()} Triệu VNĐ`, 'Doanh Thu'] : [`${value} Hồ sơ`, 'Số Vụ Việc']} contentStyle={{ backgroundColor: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
              {metric === 'cases' && <Bar name="Số vụ việc / Hồ sơ" dataKey="casesCount" fill="var(--color-primary)" radius={[6, 6, 0, 0]}>{legalPerformance.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.color || 'var(--color-primary)'} />)}</Bar>}
              {metric === 'revenue' && <Bar name="Doanh thu (Triệu VNĐ)" dataKey="revenueInMillions" fill="#10b981" radius={[6, 6, 0, 0]}>{legalPerformance.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={entry.color || '#10b981'} />)}</Bar>}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm flex flex-col justify-between">
        <div><h4 className="font-bold text-lg text-[var(--color-text-dark)] flex items-center gap-2"><Scale className="text-[var(--color-primary)]" size={20} />Cơ Cấu Doanh Thu</h4><p className="text-xs text-gray-500 mt-0.5">Tỷ trọng đóng góp doanh thu của các nhóm dịch vụ pháp lý</p></div>
        <div className="h-52 my-2 w-full flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={legalPerformance.map((item: any) => ({ name: item.name, value: item.revenue }))} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={4} dataKey="value">
                {legalPerformance.map((entry: any, index: number) => <Cell key={`pie-cell-${index}`} fill={entry.color || '#3b82f6'} />)}
              </Pie>
              <RechartsTooltip formatter={(value: any) => [`${(value / 1000000).toLocaleString()} Tr VNĐ`, 'Doanh Thu']} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-1.5 text-xs max-h-36 overflow-y-auto pr-1">
          {legalPerformance.map((item: any, index: number) => (
            <div key={index} className="flex items-center justify-between">
              <div className="flex items-center gap-2 truncate"><span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} /><span className="text-gray-700 truncate">{item.name}</span></div>
              <span className="font-bold text-gray-900 flex-shrink-0 ml-2">{(item.revenue / 1000000).toLocaleString()} Tr</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}