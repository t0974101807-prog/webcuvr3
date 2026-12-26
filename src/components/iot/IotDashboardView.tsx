import React from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Cpu,
  Power,
  Users,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AlarmEvent, AttendanceEvent, AutomationRule, IotDevice, TelemetryData } from "../../types/iot";
import { IotDigitalTwin } from "../IotDigitalTwin";
import { GatewayHealthPanel } from "./GatewayHealthPanel";

type IotDashboardViewProps = {
  language: "vi" | "en";
  devices: IotDevice[];
  weather: TelemetryData | null;
  attendanceEvents: AttendanceEvent[];
  systemAlerts: AlarmEvent[];
  automationRules: AutomationRule[];
  onMuteAlert: (id: string) => void | Promise<void>;
  onResolveAlert: (id: string) => void | Promise<void>;
};

export function IotDashboardView({
  language,
  devices,
  weather,
  attendanceEvents,
  systemAlerts,
  automationRules,
  onMuteAlert,
  onResolveAlert,
}: IotDashboardViewProps) {
  const environmentTrendData = weather
    ? [{
        name: "Mới nhất",
        temperature: weather.temperature,
        humidity: weather.humidity,
        AQI: weather.air_quality,
      }]
    : [];
  const deviceTypePieData = Object.entries(devices.reduce<Record<string, number>>((counts, device) => {
    const type = device.device_type || "other";
    counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, {})).map(([name, value], index) => ({
    name,
    value,
    color: ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#64748b"][index % 5],
  }));
  const totalDevicesPie = deviceTypePieData.reduce((sum, item) => sum + item.value, 0);
  const activeAlertCount = systemAlerts.filter((alert) => alert.status === "active").length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <MetricTile
          title="Thiết bị Online"
          value={devices.filter((device) => String(device.status).toLowerCase() === "online").length}
          subtitle="Theo trạng thái thiết bị"
          trendUp
          colorClass="bg-indigo-500/10 text-indigo-400 border-indigo-500/20"
          icon={<Activity />}
        />
        <MetricTile
          title="Thiết bị Offline"
          value={devices.filter((device) => String(device.status).toLowerCase() !== "online").length}
          subtitle="Theo trạng thái thiết bị"
          trendUp={false}
          colorClass="bg-rose-500/10 text-rose-400 border-rose-500/20"
          icon={<Power />}
        />
        <MetricTile
          title="Cảnh báo active"
          value={activeAlertCount}
          subtitle="Xem chi tiết"
          isWarning
          colorClass="bg-amber-500/10 text-amber-400 border-amber-500/20"
          icon={<AlertOctagon />}
        />
        <MetricTile
          title="Quy tắc tự động"
          value={automationRules.filter((rule) => rule.active).length}
          subtitle="Quy tắc đang kích hoạt"
          trendUp
          colorClass="bg-teal-500/10 text-teal-400 border-teal-500/20"
          icon={<Zap />}
        />
        <MetricTile
          title="Sự kiện chấm công"
          value={attendanceEvents.length}
          subtitle="Sự kiện được ghi nhận"
          trendUp
          colorClass="bg-sky-500/10 text-sky-400 border-sky-500/20"
          icon={<Users />}
        />
        <MetricTile
          title="Điện năng tiêu thụ"
          value="--"
          subtitle="Chưa có telemetry điện năng"
          trendUp={false}
          colorClass="bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/20"
          icon={<Cpu />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between border-b border-[#dfeae8] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#123447]">Thông số môi trường mới nhất</h2>
              <p className="mt-1 text-[11px] text-[#5d7380]">
                Chỉ hiển thị bản ghi telemetry mới nhất do máy chủ trả về.
              </p>
            </div>
            <span className="rounded-lg border border-[#cfe3e1] bg-[#edf7f5] px-2.5 py-1 text-[11px] font-mono font-bold text-[#0f766e]">
              {weather ? "MỚI NHẤT" : "CHƯA CÓ DỮ LIỆU"}
            </span>
          </div>

          <div className="h-[280px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={environmentTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ec4899" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#ec4899" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorHumid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: "#020617", borderColor: "#1e293b", color: "#e2e8f0" }} />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                <Area type="monotone" dataKey="temperature" name="Nhiệt độ (°C)" stroke="#ec4899" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTemp)" />
                <Area type="monotone" dataKey="humidity" name="Độ ẩm (%)" stroke="#6366f1" strokeWidth={2.5} fillOpacity={1} fill="url(#colorHumid)" />
                <Line type="monotone" dataKey="AQI" name="AQI (Chỉ số không khí)" stroke="#10b981" strokeWidth={2} activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2 border-b border-[#dfeae8] pb-3">
            <AlertOctagon className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-[#123447]">Cảnh báo thiết bị</h2>
          </div>
          <div className="max-h-[280px] flex-1 space-y-4 overflow-y-auto pr-1">
            {activeAlertCount === 0 ? (
              <p className="py-8 text-center text-xs text-[#5d7380]">
                Không có cảnh báo active trong dữ liệu hiện có.
              </p>
            ) : systemAlerts.filter((alert) => alert.status === "active").map((alert) => (
              <InsightRow
                key={alert.id}
                severity={alert.severity === "critical" ? "danger" : alert.severity === "warning" ? "warning" : "info"}
                title={alert.title}
                desc={alert.details}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IotDigitalTwin devices={devices} />
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm">
          <div>
            <div className="mb-4 flex items-center justify-between border-b border-[#dfeae8] pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0f766e]" />
                <h2 className="text-base font-bold text-[#123447]">Sự kiện chấm công</h2>
              </div>
              <span className="rounded border border-[#cfe3e1] bg-[#edf7f5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0f766e]">
                TIME-SERIES
              </span>
            </div>
            <div className="max-h-[300px] space-y-3.5 overflow-y-auto pr-1">
              {attendanceEvents.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#5d7380]">Chưa ghi nhận hoạt động nào</p>
              ) : attendanceEvents.map((event, index) => (
                <div key={event.id || index} className="flex items-center justify-between rounded-xl border border-[#dfeae8] bg-[#f7fbfa] p-2.5 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[10px] text-[#5d7380]">
                      {new Date(event.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                    <div>
                      <p className="flex items-center gap-1.5 font-bold text-[#123447]">
                        {event.employee_name}
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-mono text-indigo-700 border border-indigo-200">
                          {event.method === "face_id" ? "FaceID" : "RFID"}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#5d7380]">Quét tại {event.device_id}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700">Match {event.confidence}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between border-b border-[#dfeae8] pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 animate-pulse text-rose-500" />
              <h2 className="text-base font-bold text-[#123447]">Trung tâm Cảnh báo & Khắc phục Sự cố</h2>
            </div>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700 border border-rose-200">
              {activeAlertCount} ACTIVE
            </span>
          </div>
          <div className="max-h-[350px] space-y-3.5 overflow-y-auto pr-1">
            {systemAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex flex-col items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center ${
                  alert.status === "resolved"
                    ? "border-[#d6e7e5] bg-[#f7fbfa] opacity-60"
                    : alert.severity === "critical"
                      ? "border-rose-500/20 bg-rose-500/5 hover:bg-rose-500/10"
                      : "border-amber-500/20 bg-amber-500/5 hover:bg-amber-500/10"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${
                      alert.status === "resolved" ? "bg-slate-500" : alert.severity === "critical" ? "bg-rose-500 animate-pulse" : "bg-amber-500"
                    }`} />
                    <h3 className="text-sm font-bold tracking-tight text-[#123447]">{alert.title}</h3>
                  </div>
                  <p className="mt-1 text-[11px] text-[#5d7380]">{alert.details}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#5d7380]">
                    <span>📍 {alert.location}</span>
                    <span>•</span>
                    <span>🕒 {alert.time}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {alert.status === "active" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void onMuteAlert(alert.id)}
                        className="rounded-lg border border-[#d6e7e5] bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#123447] transition hover:bg-[#edf7f5]"
                      >
                        Tắt chuông
                      </button>
                      <button
                        type="button"
                        onClick={() => void onResolveAlert(alert.id)}
                        className="rounded-lg bg-[#0f766e] px-2.5 py-1.5 text-[10px] font-bold text-white shadow transition hover:bg-[#0d625b]"
                      >
                        Đã xử lý
                      </button>
                    </>
                  )}
                  {alert.status === "muted" && (
                    <button
                      type="button"
                      onClick={() => void onResolveAlert(alert.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white shadow transition hover:bg-emerald-500"
                    >
                      Đã xử lý
                    </button>
                  )}
                  {alert.status === "resolved" && (
                    <span className="flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                      ✓ RESOLVED
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm">
          <div className="mb-4 border-b border-[#dfeae8] pb-3">
            <h2 className="text-base font-bold text-[#123447]">Cơ cấu Thiết bị kết nối</h2>
            <p className="mt-1 text-[11px] text-[#5d7380]">Tỷ lệ phân loại các mốc phần cứng trong mạng nội bộ ERP</p>
          </div>
          <div className="relative flex h-[180px] items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={deviceTypePieData} cx="50%" cy="50%" innerRadius={55} outerRadius={75} paddingAngle={4} dataKey="value">
                  {deviceTypePieData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(value) => `${value} thiết bị`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold text-[#123447]">{totalDevicesPie}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5d7380]">Tổng mốc</span>
            </div>
          </div>
          <div className="mt-4 space-y-2 text-[11px]">
            {deviceTypePieData.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-2 text-[#5d7380]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="truncate">{item.name}</span>
                </div>
                <span className="shrink-0 font-mono font-bold text-[#123447]">
                  {item.value} ({totalDevicesPie ? Math.round((item.value / totalDevicesPie) * 100) : 0}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <GatewayHealthPanel language={language} />
    </div>
  );
}

type MetricTileProps = {
  title: string;
  value: string | number;
  subtitle: string;
  trendUp?: boolean;
  isWarning?: boolean;
  colorClass: string;
  icon: React.ReactElement;
};

function MetricTile({ title, value, subtitle, trendUp, isWarning, colorClass, icon }: MetricTileProps) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[#d6e7e5] bg-white p-4 shadow-sm transition hover:border-[#9dcfc7] hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d7380]">{title}</span>
        <div className={`rounded-xl border border-[#cfe3e1] bg-[#edf7f5] p-2 text-[#0f766e] ${colorClass}`}>
          {React.cloneElement(icon, { className: "h-4.5 w-4.5" })}
        </div>
      </div>
      <div className="mt-2.5">
        <p className="text-2xl font-extrabold text-[#123447] tracking-tight">{value}</p>
        <p className={`mt-0.5 text-[10px] font-medium ${
          isWarning ? "font-bold text-amber-700" : trendUp ? "text-emerald-700" : "text-slate-500"
        }`}>
          {subtitle}
        </p>
      </div>
    </div>
  );
}

type InsightRowProps = {
  severity: "danger" | "warning" | "success" | "info";
  title: string;
  desc: string;
};

function InsightRow({ severity, title, desc }: InsightRowProps) {
  const styles = {
    danger: { dot: "bg-rose-500", label: "text-rose-700" },
    warning: { dot: "bg-amber-500", label: "text-amber-700" },
    success: { dot: "bg-emerald-500", label: "text-emerald-700" },
    info: { dot: "bg-indigo-500", label: "text-indigo-700" },
  }[severity];

  return (
    <div className="flex gap-3 rounded-xl border border-[#dfeae8] bg-[#f7fbfa] p-3 text-xs leading-relaxed text-[#123447]">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${styles.dot}`} />
      <div>
        <h3 className={`font-bold tracking-tight ${styles.label}`}>{title}</h3>
        <p className="mt-0.5 text-[11px] text-[#5d7380]">{desc}</p>
      </div>
    </div>
  );
}
