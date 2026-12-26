import { Activity, Camera, Link2, Users } from "lucide-react";
import HardwareCameraPreview from "../HardwareCameraPreview";
import { FaceRecognitionSettings } from "./FaceRecognitionSettings";
import { FaceSdkCodePlayground, type FaceSdkLanguage } from "./FaceSdkCodePlayground";

export interface FaceScanLog {
  id: string;
  time: string;
  name: string;
  match: number | null;
}

interface FaceRecognitionViewProps {
  language: "vi" | "en";
  minFaceSize: number;
  confidenceThreshold: number;
  livenessThreshold: number;
  sdkLanguage: FaceSdkLanguage;
  logs: FaceScanLog[];
  onMinFaceSizeChange: (value: number) => void;
  onConfidenceThresholdChange: (value: number) => void;
  onLivenessThresholdChange: (value: number) => void;
  onSdkLanguageChange: (value: FaceSdkLanguage) => void;
}

export function FaceRecognitionView({
  language,
  minFaceSize,
  confidenceThreshold,
  livenessThreshold,
  sdkLanguage,
  logs,
  onMinFaceSizeChange,
  onConfidenceThresholdChange,
  onLivenessThresholdChange,
  onSdkLanguageChange,
}: FaceRecognitionViewProps) {
  const isVietnamese = language === "vi";

  return (
    <section className="space-y-6" aria-labelledby="face-recognition-title">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm md:flex-row md:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-400">
              SDK NOT CONFIGURED
            </span>
            <h2 id="face-recognition-title" className="text-base font-bold text-[#123447]">
              {isVietnamese ? "Nhận diện FaceID" : "Face recognition"}
            </h2>
          </div>
          <p className="text-xs text-[#5d7380]">
            {isVietnamese
              ? "Camera preview hoạt động qua trình duyệt. Chưa cài đặt SDK nhận diện, dữ liệu template khuôn mặt hoặc kiểm tra liveness."
              : "Camera preview runs in the browser. Recognition SDK, face templates, and liveness checks are not configured."}
          </p>
          <a
            href="https://github.com/Faceplugin-ltd/Open-Source-Face-Recognition-SDK"
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-indigo-400 underline hover:text-indigo-300"
          >
            <Link2 className="h-3.5 w-3.5" /> View SDK on GitHub
          </a>
        </div>
        <span
          role="status"
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-500"
          title={isVietnamese
            ? "Cần cấu hình biometric SDK và kho template bảo mật trước khi đăng ký khuôn mặt."
            : "Configure the biometric SDK and secure template storage before enrolling faces."}
        >
          <Users className="h-4 w-4" />
          {isVietnamese ? "FaceID chưa sẵn sàng" : "FaceID unavailable"}
        </span>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-[#d6e7e5] bg-white p-1.5 shadow-sm xl:col-span-6">
          <HardwareCameraPreview />
          <section className="rounded-b-xl border-t border-[#d6e7e5] bg-[#f7fbfa] p-4" aria-labelledby="face-scan-log-title">
            <h3 id="face-scan-log-title" className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#123447]">
              <Activity className="h-4 w-4 text-emerald-400" />
              {isVietnamese ? "Nhật ký quét khuôn mặt thời gian thực" : "Recent face scan events"}
            </h3>
            {logs.length === 0 ? (
              <p role="status" className="py-3 text-xs text-slate-500">
                {isVietnamese
                  ? "Chưa có sự kiện điểm danh bằng khuôn mặt được báo cáo."
                  : "No face scan events have been reported."}
              </p>
            ) : (
              <ul className="max-h-[140px] space-y-2 overflow-y-auto">
                {logs.map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#dfeae8] bg-white p-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      <span className="truncate font-semibold text-[#123447]">{log.name}</span>
                      <span className="shrink-0 text-[10px] text-slate-500">({log.time})</span>
                    </div>
                    <span className="shrink-0 rounded border border-indigo-500/10 bg-indigo-500/5 px-2 py-0.5 font-mono text-[10px] text-indigo-400">
                      {isVietnamese ? "Độ tin cậy" : "Confidence"}: {log.match ?? (isVietnamese ? "Chưa báo cáo" : "Not reported")}
                      {log.match == null ? "" : "%"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6 xl:col-span-6">
          <FaceRecognitionSettings
            language={language}
            minFaceSize={minFaceSize}
            confidenceThreshold={confidenceThreshold}
            livenessThreshold={livenessThreshold}
            onMinFaceSizeChange={onMinFaceSizeChange}
            onConfidenceThresholdChange={onConfidenceThresholdChange}
            onLivenessThresholdChange={onLivenessThresholdChange}
          />

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-labelledby="face-template-status-title">
            <h3 id="face-template-status-title" className="flex items-center gap-2 text-sm font-bold text-[#123447]">
              <Camera className="h-4 w-4 text-amber-400" />
              {isVietnamese ? "Kho hồ sơ khuôn mặt" : "Face template storage"}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              {isVietnamese
                ? "Kho template khuôn mặt chưa được cấu hình. Hệ thống chưa đăng ký hoặc đồng bộ hồ sơ sinh trắc học."
                : "Face template storage is not configured. Biometric profiles cannot be enrolled or synchronized."}
            </p>
          </section>

          <FaceSdkCodePlayground
            language={sdkLanguage}
            minFaceSize={minFaceSize}
            confidenceThreshold={confidenceThreshold}
            livenessThreshold={livenessThreshold}
            onLanguageChange={onSdkLanguageChange}
          />
        </div>
      </div>
    </section>
  );
}
