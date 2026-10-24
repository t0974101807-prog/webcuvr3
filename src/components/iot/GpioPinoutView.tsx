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
    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
        <div>
          <h4 className="font-bold text-white text-sm flex items-center gap-2">
            <Cpu className="w-4.5 h-4.5 text-indigo-400" />
            Sơ đồ GPIO &amp; Relay Switcher (ESP PCB)
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Mapping GPIO và giá trị gateway lưu gần nhất; chưa xác nhận trạng thái phần cứng.
          </p>
        </div>

        <label className="sr-only" htmlFor="gpio-device-select">Chọn thiết bị GPIO</label>
        <select
          id="gpio-device-select"
          value={selectedDeviceId}
          onChange={(event) => onDeviceChange(event.target.value)}
          className="p-2 bg-slate-950 border border-slate-800 text-xs font-semibold rounded-xl text-indigo-400 focus:border-indigo-500 focus:outline-none shrink-0"
        >
          <option value="" disabled>Chọn thiết bị đã đăng ký</option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>{device.name} ({device.id})</option>
          ))}
        </select>
      </div>

      <div className="bg-slate-950 p-6 rounded-xl border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
        <div className="w-full max-w-lg bg-emerald-950/40 border-2 border-emerald-500/30 rounded-xl p-5 z-10 relative">
          <div className="flex justify-between items-start mb-6">
            <div className="bg-slate-900/90 border border-slate-700 px-3 py-1.5 rounded-lg text-slate-300 font-mono text-[9px] font-bold">
              {selectedDevice?.device_type.toUpperCase() || "CHƯA CHỌN THIẾT BỊ"}
            </div>
            <div className="text-right text-[9px] font-mono font-bold text-slate-300 tracking-wider">
              {selectedDevice
                ? `THIẾT BỊ ${selectedDevice.status.toUpperCase()}`
                : "CHƯA CÓ THIẾT BỊ"}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {error ? (
              <div role="alert" className="col-span-full py-6 text-center text-xs text-rose-300">
                Không thể tải cấu hình GPIO: {error}
              </div>
            ) : !selectedDeviceId ? (
              <div role="status" className="col-span-full py-6 text-center text-xs text-slate-300">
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
                        ? "bg-indigo-950/20 border-indigo-500/40 shadow-[0_0_12px_rgba(99,102,241,0.1)]"
                        : "bg-slate-900/60 border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 bg-slate-950 rounded text-slate-400">
                          G{pin.pin}
                        </span>
                        <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${stateOn ? "bg-indigo-500 animate-pulse" : "bg-slate-600"}`} />
                      </div>
                      <p className="text-[11px] font-bold text-white mt-2 truncate">{pin.name}</p>
                      <p className="text-[9px] text-slate-400 font-mono mt-0.5">{pin.mode} • {pin.type}</p>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <span className={`text-[9px] font-bold font-mono px-1.5 py-0.5 rounded ${
                        stateOn ? "bg-indigo-500/10 text-indigo-400" : "bg-slate-950 text-slate-500"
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
                              : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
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
            <p role="status" className="mt-4 text-[10px] text-slate-400">
              Điều khiển chỉ khả dụng khi thiết bị online, MQTT đã kết nối và chân GPIO có quyền ghi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
