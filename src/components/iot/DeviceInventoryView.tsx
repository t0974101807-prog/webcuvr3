import React from "react";
import { Edit3, Link2, Plus, Trash2 } from "lucide-react";
import type { IotDevice } from "../../types/iot";

interface DeviceInventoryViewProps {
  devices: IotDevice[];
  onAddDevice: () => void;
  onEditDevice: (device: IotDevice) => void;
  onCreateRule: (device: IotDevice) => void;
  onDeleteDevice: (deviceId: string) => void;
}

function getDeviceStatusPresentation(status: string) {
  switch (status.trim().toLowerCase()) {
    case "online":
      return { label: "ONLINE", className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", pulse: true };
    case "offline":
      return { label: "OFFLINE", className: "bg-rose-500/10 text-rose-400 border-rose-500/20", pulse: false };
    case "warning":
    case "degraded":
      return { label: "CẢNH BÁO", className: "bg-amber-500/10 text-amber-400 border-amber-500/20", pulse: false };
    default:
      return { label: "CHƯA RÕ", className: "bg-slate-800 text-slate-300 border-slate-700", pulse: false };
  }
}

function formatLastSeen(value: string | null | undefined): string {
  if (!value) return "Chưa ghi nhận";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Chưa ghi nhận";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function DeviceInventoryView({
  devices,
  onAddDevice,
  onEditDevice,
  onCreateRule,
  onDeleteDevice,
}: DeviceInventoryViewProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-lg font-bold text-white">Danh sách Thiết bị Hardware Connected</h3>
          <p className="mt-1 text-xs text-slate-400">
            Đăng ký, giám sát và cấu hình bảo mật cho toàn bộ thiết bị đầu cuối Arduino, ESP32, RFID và Camera AI.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddDevice}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> Đăng ký thiết bị mới
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="select-none border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-4.5">Mã Thiết bị</th>
              <th className="px-4 py-4.5">Tên Thiết bị</th>
              <th className="px-4 py-4.5">Loại Phần cứng</th>
              <th className="px-4 py-4.5">IP / MAC Address</th>
              <th className="px-4 py-4.5">Mốc vị trí</th>
              <th className="px-4 py-4.5 text-center">Trạng thái</th>
              <th className="px-4 py-4.5">Hoạt động cuối</th>
              <th className="px-4 py-4.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-900/40">
            {devices.map((device) => {
              const status = getDeviceStatusPresentation(device.status);
              return (
                <tr key={device.id} className="transition hover:bg-slate-800/50">
                  <td className="px-4 py-4 font-mono font-bold text-indigo-400">{device.id}</td>
                  <td className="px-4 py-4 font-bold text-white">{device.name}</td>
                  <td className="px-4 py-4">
                    <span className="rounded-md border border-slate-800 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                      {device.device_type.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-mono">
                    <div>{device.ip_address || "Chưa ghi nhận"}</div>
                    <div className="text-[10px] text-slate-500">{device.mac_address || "Chưa ghi nhận"}</div>
                  </td>
                  <td className="px-4 py-4 text-slate-400">{device.location || "Chưa ghi nhận"}</td>
                  <td className="px-4 py-4 text-center">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${status.className}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${status.pulse ? "animate-pulse bg-emerald-500" : "bg-current"}`} />
                      {status.label}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-mono text-slate-400">{formatLastSeen(device.last_seen)}</td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex items-center justify-end gap-1 px-1">
                      <button
                        type="button"
                        onClick={() => onEditDevice(device)}
                        aria-label={`Chỉnh sửa thiết bị ${device.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-500/10 hover:text-indigo-400"
                        title="Chỉnh sửa thiết bị"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCreateRule(device)}
                        aria-label={`Tạo kịch bản cho ${device.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-amber-500/10 hover:text-amber-400"
                        title="Tạo kịch bản nhanh"
                      >
                        <Link2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDevice(device.id)}
                        aria-label={`Xóa thiết bị ${device.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                        title="Xóa thiết bị"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {devices.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-slate-400" role="status">
            Chưa có thiết bị nào được đăng ký.
          </p>
        )}
      </div>
    </section>
  );
}
