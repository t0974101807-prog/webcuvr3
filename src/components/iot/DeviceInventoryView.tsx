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
      return { label: "ONLINE", className: "bg-emerald-50 text-emerald-700 border-emerald-200", pulse: true };
    case "offline":
      return { label: "OFFLINE", className: "bg-rose-50 text-rose-700 border-rose-200", pulse: false };
    case "warning":
    case "degraded":
      return { label: "CẢNH BÁO", className: "bg-amber-50 text-amber-700 border-amber-200", pulse: false };
    default:
      return { label: "CHƯA RÕ", className: "bg-slate-100 text-slate-700 border-slate-300", pulse: false };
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
    <section className="space-y-4 rounded-2xl border border-[#d6e7e5] bg-[#fffdfb] p-6 shadow-sm">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-lg font-bold text-[#123447]">Danh sách Thiết bị Hardware Connected</h3>
          <p className="mt-1 text-xs text-[#5d7380]">
            Đăng ký, giám sát và cấu hình bảo mật cho toàn bộ thiết bị đầu cuối Arduino, ESP32, RFID và Camera AI.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddDevice}
          className="flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0d625b] [text-shadow:0_1px_0_rgba(0,0,0,0.12)]"
        >
          <Plus className="h-4 w-4" /> Đăng ký thiết bị mới
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#d6e7e5]">
        <table className="w-full text-left text-xs text-[#123447]">
          <thead className="select-none border-b border-[#d6e7e5] bg-[#edf7f5] text-[10px] font-bold uppercase tracking-wider text-[#5d7380]">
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
          <tbody className="divide-y divide-[#dfeae8] bg-white">
            {devices.map((device) => {
              const status = getDeviceStatusPresentation(device.status);
              return (
                <tr key={device.id} className="transition hover:bg-[#f7fbfa]">
                  <td className="px-4 py-4 font-mono font-bold text-[#0f766e]">{device.id}</td>
                  <td className="px-4 py-4 font-bold text-[#123447]">{device.name}</td>
                  <td className="px-4 py-4">
                    <span className="rounded-md border border-[#d6e7e5] bg-[#edf7f5] px-2 py-0.5 font-mono text-[10px] text-[#5d7380]">
                      {device.device_type.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-mono">
                    <div>{device.ip_address || "Chưa ghi nhận"}</div>
                    <div className="text-[10px] text-slate-500">{device.mac_address || "Chưa ghi nhận"}</div>
                  </td>
                  <td className="px-4 py-4 text-[#5d7380]">{device.location || "Chưa ghi nhận"}</td>
                  <td className="px-4 py-4 text-center">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${status.className}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${status.pulse ? "animate-pulse bg-emerald-500" : "bg-current"}`} />
                      {status.label}
                    </span>
                  </td>
                  <td className="px-4 py-4 font-mono text-[#5d7380]">{formatLastSeen(device.last_seen)}</td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex items-center justify-end gap-1 px-1">
                      <button
                        type="button"
                        onClick={() => onEditDevice(device)}
                        aria-label={`Chỉnh sửa thiết bị ${device.name}`}
                        className="rounded-lg p-1.5 text-[#5d7380] transition hover:bg-[#edf7f5] hover:text-[#0f766e]"
                        title="Chỉnh sửa thiết bị"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCreateRule(device)}
                        aria-label={`Tạo kịch bản cho ${device.name}`}
                        className="rounded-lg p-1.5 text-slate-600 transition hover:bg-amber-50 hover:text-amber-700"
                        title="Tạo kịch bản nhanh"
                      >
                        <Link2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDevice(device.id)}
                        aria-label={`Xóa thiết bị ${device.name}`}
                        className="rounded-lg p-1.5 text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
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
          <p className="px-4 py-8 text-center text-sm text-slate-500" role="status">
            Chưa có thiết bị nào được đăng ký.
          </p>
        )}
      </div>
    </section>
  );
}
