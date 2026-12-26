import React, { useEffect, useRef, useState } from "react";
import { Camera, Play, RefreshCw, ShieldAlert, StopCircle } from "lucide-react";

interface CameraDevice {
  deviceId: string;
  label: string;
}

export default function HardwareCameraPreview() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const refreshCameras = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setCameraError("Trình duyệt không hỗ trợ truy cập thiết bị camera.");
      return;
    }
    try {
      const inputs = (await navigator.mediaDevices.enumerateDevices())
        .filter(device => device.kind === "videoinput")
        .map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Camera ${index + 1}` }));
      setCameras(inputs);
      setSelectedCameraId(current => inputs.some(camera => camera.deviceId === current) ? current : inputs[0]?.deviceId || "");
      setCameraError(inputs.length ? "" : "Không tìm thấy camera được trình duyệt cấp quyền.");
    } catch {
      setCameraError("Không thể liệt kê thiết bị camera.");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera cần HTTPS hoặc localhost và quyền truy cập trình duyệt.");
      return;
    }
    stopCamera();
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
      await refreshCameras();
    } catch (error) {
      const cameraError = error instanceof DOMException ? error : null;
      setCameraError(cameraError?.name === "NotAllowedError"
        ? "Bạn đã từ chối quyền camera. Hãy cấp quyền cho trang rồi thử lại."
        : cameraError?.name === "NotFoundError"
          ? "Không tìm thấy camera đang kết nối."
          : "Không thể mở camera đã chọn.");
    }
  };

  useEffect(() => {
    void refreshCameras();
    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  return (
    <section className="flex h-full flex-col gap-4 rounded-xl border border-[#d6e7e5] bg-[#fffdfb] p-4 text-[#123447]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d6e7e5] pb-3">
        <div className="flex items-center gap-2 font-bold">
          <Camera className="h-5 w-5 text-[#0f766e]" />
          Camera phần cứng
        </div>
        <span className={`rounded-md border px-2 py-1 text-xs font-semibold ${cameraActive ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-slate-700 bg-slate-950 text-slate-400"}`}>
          {cameraActive ? "Đang truyền trực tiếp" : "Chưa kết nối"}
        </span>
      </header>

      <div className="relative flex min-h-56 flex-1 items-center justify-center overflow-hidden rounded-lg border border-[#d6e7e5] bg-[#edf7f5]">
        <video ref={videoRef} autoPlay muted playsInline className={`h-full max-h-[420px] w-full object-contain ${cameraActive ? "block" : "hidden"}`} />
        {!cameraActive && (
          <div className="flex max-w-sm flex-col items-center gap-3 px-5 text-center text-sm text-[#5d7380]">
            <Camera className="h-9 w-9 text-[#9dcfc7]" />
            <span>Chưa bật stream. Chọn camera đã kết nối rồi cấp quyền truy cập.</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select value={selectedCameraId} onChange={event => setSelectedCameraId(event.target.value)} disabled={cameraActive || cameras.length === 0} className="min-w-0 flex-1 rounded-md border border-[#d6e7e5] bg-white px-3 py-2 text-sm text-[#123447] disabled:opacity-50">
          {cameras.length === 0 && <option value="">Không có camera</option>}
          {cameras.map((camera, index) => <option key={camera.deviceId || index} value={camera.deviceId}>{camera.label}</option>)}
        </select>
        <button type="button" onClick={() => void refreshCameras()} aria-label="Làm mới danh sách camera" title="Làm mới danh sách camera" className="rounded-md border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"><RefreshCw size={17} /></button>
        {cameraActive ? (
          <button type="button" onClick={stopCamera} className="inline-flex items-center gap-2 rounded-md border border-rose-400/40 px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-500/10"><StopCircle size={16} /> Dừng camera</button>
        ) : (
          <button type="button" onClick={() => void startCamera()} disabled={!selectedCameraId && cameras.length === 0} className="inline-flex items-center gap-2 rounded-md bg-[#0f766e] px-3 py-2 text-sm font-semibold text-white hover:bg-[#0d625b] disabled:opacity-50"><Play size={16} /> Bật camera</button>
        )}
      </div>

      {cameraError && <p role="status" className="flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200"><ShieldAlert size={15} className="mt-0.5 shrink-0" />{cameraError}</p>}
      <p className="text-xs text-[#5d7380]">Preview lấy trực tiếp từ camera trình duyệt. Nhận diện khuôn mặt, liveness và chấm công AI chưa được cấu hình.</p>
    </section>
  );
}
