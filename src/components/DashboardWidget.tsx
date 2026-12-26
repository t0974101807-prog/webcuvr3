import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  MessageSquare, 
  Clock, 
  Activity, 
  Users,
  Download, 
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  BarChart
} from 'recharts';
import { fetchApi } from '../utils/api';

interface PortalActivity {
  id: string;
  type: 'document_access' | 'message_response';
  clientId: string;
  clientName: string;
  documentTitle?: string;
  responseTimeMinutes?: number;
  timestamp: any;
}

export default function DashboardWidget() {
  const [activities, setActivities] = useState<PortalActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [presence, setPresence] = useState<{ customers: number; partners: number } | null>(null);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let mounted = true;
    let inFlight = false;

    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      const [activityResult, presenceResult] = await Promise.allSettled([
        (async () => {
          const response = await fetchApi('/api/portal-activities');
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          if (!Array.isArray(data)) throw new Error('Dữ liệu hoạt động không hợp lệ.');
          return data as PortalActivity[];
        })(),
        (async () => {
          const response = await fetchApi('/api/clients/presence');
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          if (
            !data ||
            !Number.isSafeInteger(data.customers) ||
            data.customers < 0 ||
            !Number.isSafeInteger(data.partners) ||
            data.partners < 0
          ) {
            throw new Error('Dữ liệu hiện diện không hợp lệ.');
          }
          return { customers: data.customers as number, partners: data.partners as number };
        })(),
      ]);

      if (mounted) {
        if (activityResult.status === 'fulfilled') {
          setActivities(activityResult.value);
          setActivityError(null);
        } else {
          console.error('Portal activities API error:', activityResult.reason);
          setActivityError('Không thể tải hoạt động cổng khách hàng. Vui lòng kiểm tra quyền truy cập.');
        }

        if (presenceResult.status === 'fulfilled') {
          setPresence(presenceResult.value);
          setPresenceError(null);
        } else {
          console.error('Client presence API error:', presenceResult.reason);
          setPresenceError('Không thể tải số khách hàng đang hoạt động.');
        }

        if (activityResult.status === 'fulfilled' || presenceResult.status === 'fulfilled') {
          setLastUpdated(new Date());
        }
        setLoading(false);
      }
      inFlight = false;
    };

    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 15_000);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // Stats calculation
  const totalDocAccesses = activities.filter(a => a.type === 'document_access').length;
  const responseTimes = activities.filter(a => a.type === 'message_response' && typeof a.responseTimeMinutes === 'number');
  const averageResponseTime = responseTimes.length > 0
    ? Math.round(responseTimes.reduce((acc, curr) => acc + (curr.responseTimeMinutes || 0), 0) / responseTimes.length * 10) / 10
    : null;
  const onlineClients = presence ? presence.customers + presence.partners : null;
  const formatMinutes = (minutes: number) => `${minutes.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} phút`;

  // Group activity for charting (by type over the retrieved subset)
  const chartData = React.useMemo(() => {
    // Group activities by date/hour
    const groups: Record<string, { time: string; accesses: number; responses: number }> = {};
    
    // Fill the last 5 time buckets or just extract from recent 10-15 activities
    activities.slice().reverse().forEach(act => {
      if (!act.timestamp) return;
      const date = new Date(act.timestamp);
      // Format as HH:MM or DD/MM
      const label = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      if (!groups[label]) {
        groups[label] = { time: label, accesses: 0, responses: 0 };
      }
      if (act.type === 'document_access') {
        groups[label].accesses += 1;
      } else {
        groups[label].responses += 1;
      }
    });

    return Object.values(groups).slice(-8); // Get latest 8 active minute/hour slots
  }, [activities]);

  const getRecentItems = () => {
    return activities.slice(0, 5); // display latest 5 items
  };

  return (
    <div id="dashboard-portal-activity-widget" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
      {/* Title / Action Header */}
      <div id="widget-header" className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 mb-1">
            <Activity size={12} className="animate-pulse text-blue-600" />
            Thời gian thực (Real-time)
          </span>
          <h3 className="text-lg font-bold text-slate-900">Hoạt Động Cổng Khách Hàng</h3>
          <p className="text-xs text-slate-500 mt-0.5">Giám sát lượng truy cập tài liệu và tốc độ phản hồi tin nhắn</p>
        </div>
        
        <span className="text-[10px] font-semibold text-slate-400 text-right">
          Làm mới mỗi 15 giây
          {lastUpdated && <span className="block">Cập nhật {lastUpdated.toLocaleTimeString('vi-VN')}</span>}
        </span>
      </div>

      {loading ? (
        <div id="widget-loading" className="flex flex-col items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mb-2" />
          <p className="text-xs text-slate-500 font-medium">Đang tải dữ liệu cổng khách hàng…</p>
        </div>
      ) : (
        <div id="widget-content" className="space-y-6">
          {(activityError || presenceError) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                {activityError && <p>{activityError}</p>}
                {presenceError && <p>{presenceError}</p>}
              </div>
            </div>
          )}
          {/* Key Metrics Grid */}
          <div id="widget-metrics-grid" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Metric 1 */}
            <div id="metric-doc-access" className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block">Lượt truy cập tài liệu</span>
                <span className="text-2xl font-extrabold text-slate-900 mt-1 block">{totalDocAccesses}</span>
                <span className="text-[10px] text-slate-400">Trong 100 hoạt động gần nhất</span>
              </div>
              <div className="p-2.5 bg-blue-100 text-blue-700 rounded-lg">
                <FileText size={18} />
              </div>
            </div>

            {/* Metric 2 */}
            <div id="metric-response-time" className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block">Phản hồi trung bình</span>
                <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
                  {averageResponseTime === null ? 'Chưa có dữ liệu' : formatMinutes(averageResponseTime)}
                </span>
                {responseTimes.length > 0 && <span className="text-[10px] text-slate-400">Từ {responseTimes.length} lượt phản hồi gần nhất</span>}
              </div>
              <div className="p-2.5 bg-amber-100 text-amber-700 rounded-lg">
                <Clock size={18} />
              </div>
            </div>
            <div id="metric-online-clients" className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block">Khách hàng đang hoạt động</span>
                <span className="text-2xl font-extrabold text-slate-900 mt-1 block">
                  {onlineClients === null ? 'Chưa có dữ liệu' : onlineClients.toLocaleString('vi-VN')}
                </span>
                {presence && <span className="text-[10px] text-slate-400">{presence.customers} khách hàng · {presence.partners} đối tác (60 giây gần nhất)</span>}
              </div>
              <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-lg">
                <Users size={18} />
              </div>
            </div>
          </div>

          {/* Visualizing trends with Recharts */}
          <div id="widget-chart-container" className="h-44 w-full">
            <span className="text-xs font-bold text-slate-700 mb-2 block">Xu hướng hoạt động gần đây</span>
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center bg-slate-50/50 rounded-xl border border-slate-100 text-xs text-slate-400">
                Chưa đủ điểm dữ liệu để kết xuất đồ thị thời gian thực.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorAccess" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorResponse" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D7B247" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#D7B247" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ fontSize: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }} 
                  />
                  <Area type="monotone" dataKey="accesses" name="Tài liệu" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#colorAccess)" />
                  <Area type="monotone" dataKey="responses" name="Tin nhắn" stroke="#D7B247" strokeWidth={2} fillOpacity={1} fill="url(#colorResponse)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Activity Stream Feed */}
          <div id="widget-activity-feed" className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Dòng sự kiện thời gian thực</span>
              <span className="text-[10px] text-slate-400">Tự động làm mới mỗi 15 giây</span>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {getRecentItems().length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-slate-100">
                  Chưa ghi nhận hoạt động cổng khách hàng nào gần đây
                </div>
              ) : (
                getRecentItems().map((act) => (
                  <div 
                    key={act.id} 
                    id={`activity-item-${act.id}`}
                    className="p-3 bg-slate-50 rounded-lg border border-slate-100/60 flex items-start gap-2 text-xs hover:bg-slate-100/80 transition-all"
                  >
                    {act.type === 'document_access' ? (
                      <div className="p-1.5 bg-blue-100 text-blue-700 rounded-md shrink-0">
                        <Download size={12} />
                      </div>
                    ) : (
                      <div className="p-1.5 bg-amber-100 text-amber-700 rounded-md shrink-0">
                        <MessageSquare size={12} />
                      </div>
                    )}
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <strong className="text-slate-800 truncate">{act.clientName}</strong>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(act.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </div>
                      
                      <p className="text-slate-500 mt-0.5 truncate">
                        {act.type === 'document_access' ? (
                          <>Đã truy cập tài liệu: <span className="font-semibold text-slate-700">{act.documentTitle}</span></>
                        ) : (
                          <>Đã phản hồi tin nhắn sau <span className="font-semibold text-slate-700">{formatMinutes(act.responseTimeMinutes || 0)}</span></>
                        )}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
