import React from "react";
import { Settings } from "lucide-react";

type FaceRecognitionSettingsProps = {
  language: "vi" | "en";
  minFaceSize: number;
  confidenceThreshold: number;
  livenessThreshold: number;
  onMinFaceSizeChange: (value: number) => void;
  onConfidenceThresholdChange: (value: number) => void;
  onLivenessThresholdChange: (value: number) => void;
};

const rangeClassName = "w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500";

export function FaceRecognitionSettings({
  language,
  minFaceSize,
  confidenceThreshold,
  livenessThreshold,
  onMinFaceSizeChange,
  onConfidenceThresholdChange,
  onLivenessThresholdChange,
}: FaceRecognitionSettingsProps) {
  return (
    <section
      aria-labelledby="face-recognition-settings-heading"
      className="bg-white border border-[#d6e7e5] p-5 rounded-2xl shadow-sm space-y-4"
    >
      <div className="flex justify-between items-center border-b border-[#d6e7e5] pb-3">
        <h4 id="face-recognition-settings-heading" className="font-bold text-[#123447] text-sm flex items-center gap-2">
          <Settings aria-hidden="true" className="w-4 h-4 text-indigo-400" />
          Cấu hình tham số Faceplugin SDK
        </h4>
        <span className="text-[10px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
          {language === "vi" ? "Độ trễ: Chưa đo" : "Latency: not measured"}
        </span>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-200 font-semibold">
            <label htmlFor="face-min-size">Kích thước khuôn mặt tối thiểu (Min Face Size)</label>
            <output htmlFor="face-min-size" className="font-mono text-indigo-700">{minFaceSize} px</output>
          </div>
          <input
            id="face-min-size"
            type="range"
            min="20"
            max="120"
            value={minFaceSize}
            onChange={(event) => onMinFaceSizeChange(Number(event.target.value))}
            aria-describedby="face-min-size-help"
            className={rangeClassName}
          />
          <p id="face-min-size-help" className="text-[10px] text-slate-600">
            Kích thước pixel tối thiểu để SDK thực hiện trích xuất và nhận dạng.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-200 font-semibold">
            <label htmlFor="face-confidence-threshold">
              Ngưỡng tin cậy đối sánh (Verification Threshold)
            </label>
            <output htmlFor="face-confidence-threshold" className="font-mono text-indigo-700">
              {confidenceThreshold}%
            </output>
          </div>
          <input
            id="face-confidence-threshold"
            type="range"
            min="50"
            max="98"
            value={confidenceThreshold}
            onChange={(event) => onConfidenceThresholdChange(Number(event.target.value))}
            aria-describedby="face-confidence-help"
            className={rangeClassName}
          />
          <p id="face-confidence-help" className="text-[10px] text-slate-600">
            Ngưỡng chính xác cần đạt để xác nhận danh tính thành công (FAR &lt; 0.001%).
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-slate-200 font-semibold">
            <label htmlFor="face-liveness-threshold">
              Ngưỡng chống giả mạo (Liveness Threshold)
            </label>
            <output htmlFor="face-liveness-threshold" className="font-mono text-indigo-700">
              {livenessThreshold}%
            </output>
          </div>
          <input
            id="face-liveness-threshold"
            type="range"
            min="50"
            max="95"
            value={livenessThreshold}
            onChange={(event) => onLivenessThresholdChange(Number(event.target.value))}
            aria-describedby="face-liveness-help"
            className={rangeClassName}
          />
          <p id="face-liveness-help" className="text-[10px] text-slate-600">
            Ngưỡng phát hiện ảnh chụp, video giả mạo để vượt qua chấm công FaceID.
          </p>
        </div>
      </div>
    </section>
  );
}
