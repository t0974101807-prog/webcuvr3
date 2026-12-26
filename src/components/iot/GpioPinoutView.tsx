import React from "react";
import { Cpu } from "lucide-react";
import type { IotDevice } from "../../types/iot";
import {
  canControlGpioRelay,
  type GpioPinConfig,
} from "./gpioConfig";

type GpioDevice = Pick<IotDevice, "id" | "name" | "device_type" | "status">;

type GpioPinoutViewProps = {
  devices: GpioDevice[];
  selectedDeviceId: string;
  pins: GpioPinConfig[];
  error: string;
  mqttConnected: boolean;
  onDeviceChange: (deviceId: string) => void;
  onSetRelay: (pin: GpioPinConfig, state: "ON" | "OFF") => Promise<void>;
};

export function GpioPinoutView({
  devices,
  selectedDeviceId,
  pins,
  error,
  mqttConnected,
  onDeviceChange,
  onSetRelay,
}: GpioPinoutViewProps) {
  const selectedDevice = devices.find((device) => device.id === selectedDeviceId);
  const deviceOnline = selectedDevice?.status.toLowerCase() === "online";
  const hasRelay = pins.some((pin) => pin.type === "relay");

  return (
    <div className="bg-[#fffdfb] border border-[#d6e7e5] p-5 rounded-2xl shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#d6e7e5] pb-3">
        <div>
          <h4 className="font-bold text-white text-sm flex items-center gap-2">
            <Cpu className="w-4.5 h-4.5 text-indigo-400" />
            <span className="text-[#123447]">Sơ đồ GPIO &amp; Relay Switcher (ESP PCB)</span>
          </h4>
          <p className="text-[11px] text-[#5d7380] mt-0.5">
            Mapping GPIO và giá trị gateway lưu gần nhất; chưa xác nhận trạng thái phần cứng.
          </p>
        </div>

        <label className="sr-only" htmlFor="gpio-device-select">Chọn thiết bị GPIO</label>
        <select
          id="gpio-device-select"
          value={selectedDeviceId}
          onChange={(event) => onDeviceChange(event.target.value)}
          className="p-2 bg-white border border-[#d6e7e5] text-xs font-semibold rounded-xl text-[#0f766e] focus:border-[#0f766e] focus:outline-none shrink-0"
        >
          <option value="" disabled>Chọn thiết bị đã đăng ký</option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>{device.name} ({device.id})</option>
          ))}
        </select>
      </div>

      <div className="bg-[#f7fbfa] p-6 rounded-xl border border-[#d6e7e5] flex flex-col items-center justify-center relative overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
        <div className="w-full max-w-lg bg-[#edf7f5] border-2 border-[#cfe3e1] rounded-xl p-5 z-10 relative">
          <div className="flex justify-between items-start mb-6">
            <div className="bg-white border border-[#d6e7e5] px-3 py-1.5 rounded-lg text-[#123447] font-mono text-[9px] font-bold">
              {selectedDevice?.device_type.toUpperCase() || "CHƯA CHỌN THIẾT BỊ"}
            </div>
            <div className="text-right text-[9px] font-mono font-bold text-slate-600 tracking-wider">
              {selectedDevice
                ? `THIẾT BỊ ${selectedDevice.status.toUpperCase()}`
                : "CHƯA CÓ THIẾT BỊ"}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {error ? (
              <div role="alert" className="col-span-full py-6 text-center text-xs text-rose-700">
                Không thể tải cấu hình GPIO: {error}
              </div>
            ) : !selectedDeviceId ? (
              <div role="status" className="col-span-full py-6 text-center text-xs text-slate-600">
                Chưa có thiết bị được chọn. Hãy đăng ký hoặc chọn thiết bị trước khi quản lý GPIO.
              </div>
            ) : pins.length === 0 ? (
              <div className="col-span-full text-center py-6 text-xs text-slate-500 font-mono">
                Chưa cấu hình chân GPIO nào cho thiết bị. Hãy đăng ký GPIO bên dưới!
              </div>
            ) : (
              pins.map((pin) => {
                const isRelay = pin.type === "relay";
                const stateOn = pin.current_value === "ON" || pin.current_value === "HIGH";
                const controlEnabled = canControlGpioRelay(pin, deviceOnline === true, mqttConnected);

                return (
                  <div
                    key={pin.pin}
                    className={`p-3 rounded-xl border flex flex-col justify-between h-28 relative group transition-all ${
                      stateOn
                        ? "bg-[#e5f3f0] border-[#9dcfc7] shadow-sm"
                        : "bg-white border-[#d6e7e5]"
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 bg-[#edf7f5] border border-[#d6e7e5] rounded text-[#45616e]">
                          G{pin.pin}
                        </span>
                        <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${stateOn ? "bg-indigo-500 animate-pulse" : "bg-slate-600"}`} />
                      </div>
                      <p className="text-[11px] font-bold text-[#123447] mt-2 truncate">{pin.name}</p>
                      <p className="text-[9px] text-slate-600 font-mono mt-0.5">{pin.mode} • {pin.type}</p>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <span className={`text-[9px] font-bold font-mono px-1.5 py-0.5 rounded ${
                        stateOn ? "bg-indigo-50 text-indigo-700 border border-indigo-200" : "bg-slate-100 text-slate-700 border border-slate-300"
                      }`}>
                        {pin.current_value}
                      </span>
                      {isRelay && (
                        <button
                          type="button"
                          aria-label={`${stateOn ? "Tắt" : "Bật"} ${pin.name}`}
                          title={!controlEnabled
                            ? "Cần thiết bị online, MQTT đã kết nối và GPIO có quyền ghi."
                            : undefined}
                          disabled={!controlEnabled}
                          onClick={() => {
                            if (!controlEnabled) return;
                            void onSetRelay(pin, stateOn ? "OFF" : "ON");
                          }}
                          className={`px-2 py-1 text-[9px] font-bold rounded-lg transition-colors border disabled:cursor-not-allowed disabled:opacity-50 ${
                            stateOn
                              ? "bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500"
                              : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {stateOn ? "TẮT" : "BẬT"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {hasRelay && (
            <p role="status" className="mt-4 text-[10px] text-slate-600">
              Điều khiển chỉ khả dụng khi thiết bị online, MQTT đã kết nối và chân GPIO có quyền ghi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
