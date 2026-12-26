import React from "react";
import { Settings } from "lucide-react";
import {
  getGpioModeForType,
  type GpioConfigurationForm as GpioForm,
} from "./gpioConfig";

type GpioConfigurationFormProps = {
  deviceSelected: boolean;
  form: GpioForm;
  onChange: (form: GpioForm) => void;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
};

export function GpioConfigurationForm({
  deviceSelected,
  form,
  onChange,
  onSubmit,
}: GpioConfigurationFormProps) {
  const updateType = (type: GpioForm["type"]) => {
    onChange({ ...form, type, mode: getGpioModeForType(type) });
  };

  return (
    <div className="bg-[#fffdfb] border border-[#d6e7e5] p-5 rounded-2xl shadow-sm space-y-4">
      <h4 className="font-bold text-[#123447] text-sm border-b border-[#d6e7e5] pb-3 flex items-center gap-2">
        <Settings aria-hidden="true" className="w-4.5 h-4.5 text-emerald-400" />
        Cài đặt &amp; Phân cấu hình chân GPIO cho ESP
      </h4>

      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <label htmlFor="gpio-pin" className="block text-slate-600 font-semibold mb-1.5">Mã chân Pin (GPIO)</label>
          <input
            id="gpio-pin"
            type="text"
            value={form.pin}
            onChange={(event) => onChange({ ...form, pin: event.target.value })}
            placeholder="Ví dụ: 2, 4, 12"
            className="w-full p-2.5 bg-white border border-[#d6e7e5] rounded-xl text-[#123447] font-mono"
            required
          />
        </div>
        <div>
          <label htmlFor="gpio-name" className="block text-slate-600 font-semibold mb-1.5">Tên nhãn chân</label>
          <input
            id="gpio-name"
            type="text"
            value={form.name}
            onChange={(event) => onChange({ ...form, name: event.target.value })}
            placeholder="Ví dụ: Đèn phòng họp"
            className="w-full p-2.5 bg-white border border-[#d6e7e5] rounded-xl text-[#123447]"
            required
          />
        </div>
        <div>
          <label htmlFor="gpio-mode" className="block text-slate-600 font-semibold mb-1.5">Chế độ Mode (theo loại)</label>
          <select
            id="gpio-mode"
            aria-label="Chế độ GPIO được xác định theo loại chân"
            value={getGpioModeForType(form.type)}
            disabled
            className="w-full p-2.5 bg-slate-100 border border-slate-300 rounded-xl text-slate-700 font-bold text-xs disabled:cursor-not-allowed disabled:opacity-80"
          >
            <option value="OUTPUT">OUTPUT (Điều khiển/Relay)</option>
            <option value="INPUT">INPUT (Cảm biến/Nút bấm)</option>
          </select>
        </div>
        <div>
          <label htmlFor="gpio-type" className="block text-slate-600 font-semibold mb-1.5">Loại cảm biến / tải</label>
          <select
            id="gpio-type"
            value={form.type}
            onChange={(event) => updateType(event.target.value as GpioForm["type"])}
            className="w-full p-2.5 bg-white border border-[#d6e7e5] rounded-xl text-[#123447] font-bold text-xs"
          >
            <option value="relay">RELAY (Rơ le đóng ngắt)</option>
            <option value="temperature">TEMPERATURE (Nhiệt độ)</option>
            <option value="humidity">HUMIDITY (Độ ẩm)</option>
            <option value="motion">MOTION (Chuyển động)</option>
            <option value="light">LIGHT (Ánh sáng)</option>
            <option value="pwm">PWM</option>
            <option value="digital_input">DIGITAL INPUT</option>
            <option value="digital_output">DIGITAL OUTPUT</option>
          </select>
        </div>

        <div className="sm:col-span-4 flex justify-end">
          {!deviceSelected && (
            <p role="status" className="mr-auto self-center text-[11px] text-amber-700">
              Chọn thiết bị đã đăng ký để lưu cấu hình GPIO.
            </p>
          )}
          <button
            type="submit"
            disabled={!deviceSelected}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md transition"
          >
            Lưu mapping GPIO
          </button>
        </div>
      </form>
    </div>
  );
}
