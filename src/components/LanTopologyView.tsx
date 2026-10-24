import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Cable, Loader2, RefreshCw, Router, Wifi, WifiOff } from "lucide-react";
import { fetchApi } from "../utils/api";
import type { LanDeviceSnapshot, LanInterfaceStatus, LanTopologySnapshot } from "../services/LanTopologyMonitor";
import {
  createLanTopologyDemoSnapshot,
  isLanTopologyDemoLinkConnected,
  toggleLanTopologyDemoDevice,
  toggleLanTopologyDemoInterface,
} from "./LanTopologyDemo";
import LanTopologySettingsPanel from "./LanTopologySettingsPanel";

interface LanTopologyViewProps {
  language: "vi" | "en";
}

interface DevicePosition {
  device: LanDeviceSnapshot;
  left: number;
  top: number;
}

const STATUS_COLORS = {
  ONLINE: "border-emerald-300 bg-emerald-50 text-emerald-700",
  OFFLINE: "border-rose-300 bg-rose-50 text-rose-700",
} as const;

const INTERFACE_STATUS_COLORS: Record<LanInterfaceStatus, string> = {
  UP: "bg-emerald-500",
  DOWN: "bg-rose-500",
  TESTING: "bg-amber-500",
  UNKNOWN: "bg-slate-400",
  DORMANT: "bg-amber-500",
  NOT_PRESENT: "bg-slate-400",
  LOWER_LAYER_DOWN: "bg-rose-500",
};

function formatRate(bytesPerSecond: number, language: "vi" | "en"): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "0 B/s";
  const units = ["B/s", "KiB/s", "MiB/s", "GiB/s"];
  let value = bytesPerSecond;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: unitIndex === 0 ? 0 : 1,
  }).format(value)} ${units[unitIndex]}`;
}

function formatUptime(seconds: number | null, language: "vi" | "en"): string {
  if (seconds === null) return language === "vi" ? "Không có dữ liệu uptime" : "Uptime unavailable";
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  return language === "vi"
    ? `${days} ngày ${hours} giờ ${minutes} phút`
    : `${days}d ${hours}h ${minutes}m`;
}

function formatTimestamp(timestamp: string | null, language: "vi" | "en"): string {
  if (!timestamp) return "—";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

export default function LanTopologyView({ language }: LanTopologyViewProps) {
  const [snapshot, setSnapshot] = useState<LanTopologySnapshot | null>(null);
  const [demoSnapshot, setDemoSnapshot] = useState(createLanTopologyDemoSnapshot);
  const [showDemoPreview, setShowDemoPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const text = language === "vi" ? {
    title: "Giám sát mạng LAN",
    subtitle: "Sơ đồ thiết bị và lưu lượng mạng đọc trực tiếp qua SNMP.",
    refresh: "Làm mới",
    lastUpdated: "Cập nhật gần nhất",
    devices: "Thiết bị",
    online: "Đang hoạt động",
    traffic: "Lưu lượng tổng",
    receive: "Nhận",
    transmit: "Gửi",
    interfaces: "Cổng mạng",
    uptime: "Thời gian hoạt động",
    noInterfaces: "Thiết bị chưa cung cấp dữ liệu cổng mạng.",
    notConfiguredTitle: "Chưa cấu hình SNMP",
    notConfiguredBody: "Quản trị viên có thể liên kết switch hoặc router bên dưới. Thiết bị cần bật SNMP v2c và cho phép truy vấn chỉ-đọc từ máy chủ.",
    retry: "Thử lại",
    failed: "Không thể tải dữ liệu giám sát mạng.",
    unauthorized: "Bạn không có quyền xem giám sát hệ thống.",
    empty: "Chưa có thiết bị nào được khai báo.",
    status: { NOT_CONFIGURED: "Chưa cấu hình", ONLINE: "Bình thường", DEGRADED: "Có thiết bị lỗi", OFFLINE: "Mất kết nối" },
    deviceOnline: "Đang hoạt động",
    deviceOffline: "Không phản hồi",
    interfaceWarning: "Thiết bị phản hồi nhưng không đọc được bảng cổng mạng.",
    ports: (count: number) => `${count} cổng`,
    demoPreview: "Xem giao diện mô phỏng",
    exitDemoPreview: "Thoát bản mô phỏng",
    demoNotice: "Đang xem dữ liệu mô phỏng. Thiết bị, địa chỉ và lưu lượng chỉ để minh họa; không phải dữ liệu SNMP thật và không được lưu vào cấu hình.",
    simulateDisconnect: "Mô phỏng mất kết nối",
    simulateReconnect: "Mô phỏng kết nối lại",
    simulatePortDown: "Tắt cổng",
    simulatePortUp: "Bật cổng",
    interfaceStatus: { UP: "Đang bật", DOWN: "Đang tắt", TESTING: "Đang kiểm tra", UNKNOWN: "Không rõ", DORMANT: "Chờ", NOT_PRESENT: "Không có", LOWER_LAYER_DOWN: "Lớp dưới mất kết nối" },
  } : {
    title: "LAN Topology Monitor",
    subtitle: "Network topology and traffic polled directly over SNMP.",
    refresh: "Refresh",
    lastUpdated: "Last updated",
    devices: "Devices",
    online: "Online",
    traffic: "Aggregate traffic",
    receive: "Receive",
    transmit: "Transmit",
    interfaces: "Interfaces",
    uptime: "Uptime",
    noInterfaces: "This device has not provided interface data.",
    notConfiguredTitle: "SNMP is not configured",
    notConfiguredBody: "An administrator can link a switch or router below. The device must enable SNMP v2c and allow read-only queries from this server.",
    retry: "Try again",
    failed: "Unable to load LAN monitoring data.",
    unauthorized: "You are not authorized to view system monitoring.",
    empty: "No devices are configured.",
    status: { NOT_CONFIGURED: "Not configured", ONLINE: "Healthy", DEGRADED: "Degraded", OFFLINE: "Offline" },
    deviceOnline: "Online",
    deviceOffline: "Unreachable",
    interfaceWarning: "The device responded, but its interface table could not be read.",
    ports: (count: number) => `${count} ports`,
    demoPreview: "Preview linked-device view",
    exitDemoPreview: "Exit preview",
    demoNotice: "Demo data is on display. Devices, addresses, and traffic are illustrative only—not live SNMP data—and are not saved to configuration.",
    simulateDisconnect: "Simulate disconnect",
    simulateReconnect: "Simulate reconnect",
    simulatePortDown: "Disable port",
    simulatePortUp: "Enable port",
    interfaceStatus: { UP: "Up", DOWN: "Down", TESTING: "Testing", UNKNOWN: "Unknown", DORMANT: "Dormant", NOT_PRESENT: "Not present", LOWER_LAYER_DOWN: "Lower layer down" },
  };
  const displaySnapshot = showDemoPreview ? demoSnapshot : snapshot;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let requestInProgress = false;

    const loadSnapshot = async () => {
      if (requestInProgress) return;
      requestInProgress = true;
      setLoading(true);
      try {
        const response = await fetchApi("/api/system/lan-topology", { signal: controller.signal });
        const result = await response.json() as {
          success?: boolean;
          data?: LanTopologySnapshot;
          error?: string;
        };
        if (!response.ok || !result.success || !result.data) {
          if (response.status === 401 || response.status === 403) throw new Error(text.unauthorized);
          throw new Error(result.error || text.failed);
        }
        if (active) {
          setSnapshot(result.data);
          setError(null);
        }
      } catch (caughtError) {
        if (!active || controller.signal.aborted) return;
        setError(caughtError instanceof Error ? caughtError.message : text.failed);
      } finally {
        requestInProgress = false;
        if (active) setLoading(false);
      }
    };

    void loadSnapshot();
    const interval = setInterval(() => void loadSnapshot(), snapshot?.pollIntervalMs ?? 15_000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(interval);
    };
  }, [refreshVersion, snapshot?.pollIntervalMs, text.failed, text.unauthorized]);

  const layout = useMemo(() => {
    if (!displaySnapshot?.devices.length) return { positions: [] as DevicePosition[], width: 0, height: 0 };
    const devicesById = new Map(displaySnapshot.devices.map((device) => [device.id, device]));
    const levels = new Map<string, number>();
    const depthOf = (id: string, visiting = new Set<string>()): number => {
      const cached = levels.get(id);
      if (cached !== undefined) return cached;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const parentId = devicesById.get(id)?.parentId;
      const depth = parentId && devicesById.has(parentId) ? depthOf(parentId, visiting) + 1 : 0;
      visiting.delete(id);
      levels.set(id, depth);
      return depth;
    };
    const grouped = new Map<number, LanDeviceSnapshot[]>();
    for (const device of displaySnapshot.devices) {
      const depth = depthOf(device.id);
      grouped.set(depth, [...(grouped.get(depth) ?? []), device]);
    }
    const maxDepth = Math.max(...grouped.keys());
    const maxRows = Math.max(...[...grouped.values()].map((group) => group.length));
    const positions = [...grouped.entries()].flatMap(([depth, devices]) =>
      devices.map((device, row) => ({
        device,
        left: 36 + depth * 320,
        top: 36 + row * 198,
      })),
    );
    return {
      positions,
      width: 36 + maxDepth * 320 + 292,
      height: 36 + maxRows * 198 + 12,
    };
  }, [displaySnapshot]);

  const positionsById = useMemo(
    () => new Map(layout.positions.map((position) => [position.device.id, position])),
    [layout.positions],
  );
  const onlineDevices = displaySnapshot?.devices.filter((device) => device.status === "ONLINE").length ?? 0;
  const totalReceiveRate = displaySnapshot?.devices.reduce((sum, device) => sum + device.receiveBytesPerSecond, 0) ?? 0;
  const totalTransmitRate = displaySnapshot?.devices.reduce((sum, device) => sum + device.transmitBytesPerSecond, 0) ?? 0;

  return (
    <section className="space-y-6" aria-labelledby="lan-topology-title">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
            <Router size={15} aria-hidden="true" />
            {language === "vi" ? "HẠ TẦNG · MẠNG NỘI BỘ" : "INFRASTRUCTURE · LOCAL NETWORK"}
          </div>
          <h2 id="lan-topology-title" className="text-2xl font-black tracking-tight text-slate-900">{text.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{text.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDemoPreview((current) => !current)}
            aria-pressed={showDemoPreview}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${showDemoPreview ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-800"}`}
          >
            {showDemoPreview ? text.exitDemoPreview : text.demoPreview}
          </button>
          <button
            type="button"
            onClick={() => setRefreshVersion((version) => version + 1)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-sky-300 hover:text-sky-800 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            {text.refresh}
          </button>
        </div>
      </header>

      {showDemoPreview && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
          <span className="font-bold">{language === "vi" ? "BẢN XEM TRƯỚC · MÔ PHỎNG" : "PREVIEW · SIMULATED"}</span>
          <span className="ml-2">{text.demoNotice}</span>
        </div>
      )}

      {loading && !displaySnapshot && !error && (
        <div className="flex min-h-48 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
          <Loader2 size={20} className="animate-spin text-sky-600" />
          {language === "vi" ? "Đang đọc trạng thái thiết bị…" : "Reading device status…"}
        </div>
      )}

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <span className="flex items-center gap-2"><AlertTriangle size={17} />{error}</span>
          <button type="button" onClick={() => setRefreshVersion((version) => version + 1)} className="font-bold underline underline-offset-2">
            {text.retry}
          </button>
        </div>
      )}

      {!showDemoPreview && displaySnapshot?.configured === false && (
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-100 p-2 text-amber-800"><AlertTriangle size={20} /></div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900">{text.notConfiguredTitle}</h3>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{text.notConfiguredBody}</p>
            </div>
          </div>
        </div>
      )}

      {displaySnapshot?.configured && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label={text.status[displaySnapshot.status]} value={text.status[displaySnapshot.status]} icon={<Wifi size={17} />} tone={displaySnapshot.status === "ONLINE" ? "green" : displaySnapshot.status === "DEGRADED" ? "amber" : "rose"} />
            <SummaryCard label={text.devices} value={`${onlineDevices}/${displaySnapshot.devices.length}`} icon={<Router size={17} />} tone="blue" />
            <SummaryCard label={text.receive} value={formatRate(totalReceiveRate, language)} icon={<ArrowDownToLine size={17} />} tone="cyan" />
            <SummaryCard label={text.transmit} value={formatRate(totalTransmitRate, language)} icon={<ArrowUpFromLine size={17} />} tone="violet" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{text.traffic} · {text.receive}: {formatRate(totalReceiveRate, language)} · {text.transmit}: {formatRate(totalTransmitRate, language)}</span>
            <span>{text.lastUpdated}: {formatTimestamp(displaySnapshot.lastUpdatedAt, language)}</span>
          </div>

          {displaySnapshot.devices.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{text.empty}</div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50/80 p-4 shadow-inner">
              <div className="relative" style={{ width: layout.width, height: layout.height }}>
                <svg
                  className="pointer-events-none absolute inset-0"
                  width={layout.width}
                  height={layout.height}
                  aria-hidden="true"
                >
                  {displaySnapshot.links.map((link) => {
                    const parent = positionsById.get(link.parentId);
                    const child = positionsById.get(link.childId);
                    if (!parent || !child) return null;
                    const startX = parent.left + 276;
                    const startY = parent.top + 73;
                    const endX = child.left;
                    const endY = child.top + 73;
                    const linkConnected = isLanTopologyDemoLinkConnected(displaySnapshot, link);
                    return (
                      <path
                        key={`${link.parentId}-${link.childId}`}
                        d={`M ${startX} ${startY} C ${startX + 36} ${startY}, ${endX - 36} ${endY}, ${endX} ${endY}`}
                        fill="none"
                        stroke={linkConnected ? "#0ea5e9" : "#94a3b8"}
                        strokeWidth="2"
                        strokeDasharray={linkConnected ? undefined : "6 5"}
                      />
                    );
                  })}
                </svg>
                {layout.positions.map(({ device, left, top }) => (
                  <article
                    key={device.id}
                    className={`absolute w-[276px] rounded-2xl border bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${device.status === "ONLINE" ? "border-slate-200" : "border-rose-200"}`}
                    style={{ left, top } satisfies CSSProperties}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className={`rounded-lg p-2 ${device.status === "ONLINE" ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`}>
                          {device.status === "ONLINE" ? <Router size={17} /> : <WifiOff size={17} />}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-slate-900" title={device.name}>{device.name}</h3>
                          <p className="font-mono text-[11px] text-slate-500">{device.host}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold ${STATUS_COLORS[device.status]}`}>
                        {device.status === "ONLINE" ? text.deviceOnline : text.deviceOffline}
                      </span>
                    </div>
                    <p className="mt-3 truncate text-xs text-slate-500" title={device.systemName ?? device.description ?? undefined}>
                      {device.systemName ?? device.description ?? formatUptime(device.uptimeSeconds, language)}
                    </p>
                    {device.status === "ONLINE" ? (
                      <>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <span className="flex items-center gap-1.5 text-cyan-800"><ArrowDownToLine size={13} />{formatRate(device.receiveBytesPerSecond, language)}</span>
                          <span className="flex items-center gap-1.5 text-violet-800"><ArrowUpFromLine size={13} />{formatRate(device.transmitBytesPerSecond, language)}</span>
                        </div>
                        {device.interfaceWarning && <p className="mt-2 text-[11px] leading-4 text-amber-700">{text.interfaceWarning}</p>}
                        <details className="group mt-3 border-t border-slate-100 pt-2">
                          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-600">
                            <span className="flex items-center gap-1.5"><Cable size={13} />{text.interfaces} · {text.ports(device.interfaces.length)}</span>
                            <span aria-hidden="true" className="transition group-open:rotate-180">⌄</span>
                          </summary>
                          {device.interfaces.length > 0 ? (
                            <ul className="mt-2 max-h-36 space-y-2 overflow-y-auto pr-1">
                              {device.interfaces.map((networkInterface) => (
                                <li key={networkInterface.index} className="flex items-start justify-between gap-2 text-[11px]">
                                  <div className="min-w-0">
                                    <span className="flex items-center gap-1.5">
                                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${INTERFACE_STATUS_COLORS[networkInterface.status]}`} />
                                      <span className="truncate text-slate-700" title={networkInterface.name}>{networkInterface.name}</span>
                                      <span className="shrink-0 text-slate-500">{text.interfaceStatus[networkInterface.status]}</span>
                                    </span>
                                    <span className="mt-1 block text-slate-500">
                                      ↓ {formatRate(networkInterface.receiveBytesPerSecond, language)} · ↑ {formatRate(networkInterface.transmitBytesPerSecond, language)}
                                    </span>
                                  </div>
                                  {showDemoPreview && (
                                    <button
                                      type="button"
                                      onClick={() => setDemoSnapshot((current) =>
                                        toggleLanTopologyDemoInterface(current, device.id, networkInterface.index))}
                                      aria-label={`${networkInterface.status === "UP" ? text.simulatePortDown : text.simulatePortUp}: ${networkInterface.name}`}
                                      className="shrink-0 rounded border border-slate-200 px-1.5 py-1 font-semibold text-slate-600 hover:border-sky-300 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                                    >
                                      {networkInterface.status === "UP" ? text.simulatePortDown : text.simulatePortUp}
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          ) : <p className="mt-2 text-[11px] text-slate-500">{text.noInterfaces}</p>}
                        </details>
                      </>
                    ) : (
                      <p className="mt-2 text-xs text-rose-700">{language === "vi" ? "Kiểm tra nguồn, kết nối mạng và cấu hình SNMP chỉ đọc." : "Check power, network connectivity, and read-only SNMP settings."}</p>
                    )}
                    {showDemoPreview && (
                      <button
                        type="button"
                        onClick={() => setDemoSnapshot((current) => toggleLanTopologyDemoDevice(current, device.id))}
                        aria-label={`${device.status === "ONLINE" ? text.simulateDisconnect : text.simulateReconnect}: ${device.name}`}
                        className={`mt-3 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${device.status === "ONLINE" ? "border-rose-200 text-rose-700 hover:bg-rose-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`}
                      >
                        {device.status === "ONLINE" ? <WifiOff size={13} aria-hidden="true" /> : <Wifi size={13} aria-hidden="true" />}
                        {device.status === "ONLINE" ? text.simulateDisconnect : text.simulateReconnect}
                      </button>
                    )}
                    <p className="mt-2 text-[10px] text-slate-400">{text.uptime}: {formatUptime(device.uptimeSeconds, language)}</p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <LanTopologySettingsPanel
        language={language}
        onDeviceSaved={() => setRefreshVersion((version) => version + 1)}
      />
    </section>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone: "green" | "amber" | "rose" | "blue" | "cyan" | "violet";
}) {
  const toneClasses = {
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
    blue: "bg-blue-50 text-blue-700",
    cyan: "bg-cyan-50 text-cyan-800",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <span className={`rounded-lg p-2 ${toneClasses[tone]}`}>{icon}</span>
        {label}
      </div>
      <p className="mt-3 text-xl font-black tracking-tight text-slate-900">{value}</p>
    </div>
  );
}
