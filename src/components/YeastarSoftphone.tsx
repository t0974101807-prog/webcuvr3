import React, { useState, useEffect, useRef } from "react";
import { fetchApi } from "../utils/api";
import { io } from "../utils/socket-client";
import { mapRoleToDb } from "../utils/role";
import { getCallControlOutcome, getInitialCallUiState } from "../controllers/telephonyState";
import { 
  Phone, PhoneOff, PhoneCall, PhoneIncoming, Search, Clock, Play, Pause,
  Volume2, VolumeX, Mic, MicOff, Settings, Check, RefreshCw, Trash2, X, Plus, Star,
  AlertTriangle, Sliders, Info, ShieldAlert, CheckCircle, Database
} from "lucide-react";

interface CallLog {
  id: string;
  name: string;
  phone: string;
  type: "incoming" | "outgoing" | "missed";
  duration: number; // in seconds
  timestamp: string;
  hasRecording: boolean;
  recordingUrl?: string;
  staffName?: string;
  status?: "connected" | "failed" | "no_answer" | "busy";
  transcript?: string;
  isViolated?: boolean;
  violatedKeywords?: string[];
  dossierId?: string;
}

interface YeastarSoftphoneProps {
  language: "vi" | "en";
  user?: any;
  onClose?: () => void;
  initialPhone?: string;
  initialName?: string;
}

export default function YeastarSoftphone({ language, user, onClose, initialPhone, initialName }: YeastarSoftphoneProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [telephonyMode, setTelephonyMode] = useState<"gateway" | "simulation" | "unconfigured">("unconfigured");
  const [callOperationError, setCallOperationError] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [callState, setCallState] = useState<"idle" | "dialing" | "ringing" | "connected" | "incoming" | "failed">("idle");
  const [currentCall, setCurrentCall] = useState<{ id?: string; name: string; phone: string; dossierId?: string } | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isSendingDtmf, setIsSendingDtmf] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [searchLog, setSearchLog] = useState("");
  
  // Simulation Simulation Option State
  const [connectionFailureSim, setConnectionFailureSim] = useState(false);

  // Load call logs
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);

  const [activeTab, setActiveTab] = useState<"dialer" | "logs">("dialer");

  const durationTimerRef = useRef<NodeJS.Timeout | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentCallRef = useRef(currentCall);
  currentCallRef.current = currentCall;

  // Load call logs from API on mount
  useEffect(() => {
    const loadCallsFromApi = async () => {
      try {
        const data = await fetchApi("/api/calls");
        if (Array.isArray(data)) {
          const parsed = data.map((item: any) => ({
            ...item,
            hasRecording: Boolean(item.hasRecording),
            isViolated: Boolean(item.isViolated),
            violatedKeywords: typeof item.violatedKeywords === 'string' ? JSON.parse(item.violatedKeywords || '[]') : item.violatedKeywords || []
          }));
          setCallLogs(parsed);
        }
      } catch (e) {
        console.error("Failed to load calls from API:", e);
      }
    };
    loadCallsFromApi();

    let s: any = null;
    try {
      s = io();
      s.on("connect", () => s.emit("join_erp"));
      const updateCall = (call: any) => {
        if (String(call?.id || call?.call_id) !== String(currentCallRef.current?.id || "")) return;
        const status = String(call.status || "").toUpperCase();
        if (["DIALING", "RINGING", "CONNECTED"].includes(status)) setCallState(status.toLowerCase() as any);
        if (["ENDED", "MISSED", "FAILED", "REJECTED", "BUSY"].includes(status)) {
          setCallState(["ENDED", "MISSED", "REJECTED"].includes(status) ? "idle" : "failed");
          setCurrentCall(null);
          setIsMuted(false);
          setIsOnHold(false);
          if (call.dossierId) window.dispatchEvent(new CustomEvent("yeastar-call-ended", { detail: { dossierId: call.dossierId } }));
        }
      };
      s.on("telephony_dialing", updateCall);
      s.on("telephony_ringing", updateCall);
      s.on("telephony_connected", updateCall);
      s.on("telephony_incoming_call", (call: any) => {
        if (String(call?.ownerUserId) !== String(user?.id)) return;
        setCurrentCall({ ...call, id: String(call.id) });
        setCallState("incoming");
      });
      s.on("telephony_ended", (call: any) => {
        updateCall(call);
        loadCallsFromApi();
      });
      s.on("call_log_updated", loadCallsFromApi);
    } catch (e) {}

    return () => {
      if (s) s.disconnect();
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    const checkGateway = async () => {
      try {
        const response = await fetchApi("/api/telephony/status");
        const data = await response.json();
        if (!active || !response.ok) return;
        setTelephonyMode(data.mode);
        setIsConnected(Boolean(data.configured || data.simulationEnabled));
      } catch {
        if (active) {
          setTelephonyMode("unconfigured");
          setIsConnected(false);
        }
      }
    };
    void checkGateway();
    const interval = setInterval(checkGateway, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (initialPhone) setPhoneInput(initialPhone);
  }, [initialPhone]);

  // Listen to global dialing events (can dial from case lists)
  useEffect(() => {
    const handleGlobalDial = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.phone) {
        const { phone, name, dossierId } = customEvent.detail;
        setPhoneInput(phone);
        setActiveTab("dialer");
        // Start call automatically
        triggerCall(phone, name || "Khách hàng", dossierId);
      }
    };

    const handleGlobalHangup = () => {
      handleHangup();
    };

    window.addEventListener("yeastar-call", handleGlobalDial);
    window.addEventListener("yeastar-hangup", handleGlobalHangup);
    return () => {
      window.removeEventListener("yeastar-call", handleGlobalDial);
      window.removeEventListener("yeastar-hangup", handleGlobalHangup);
    };
  }, [callState, currentCall, callDuration]);

  // Timer logic for active call
  useEffect(() => {
    if (callState === "connected") {
      durationTimerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
        durationTimerRef.current = null;
      }
      setCallDuration(0);
    }
    return () => {
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
      }
    };
  }, [callState]);

  // DTMF Tone Generator
  const playDTMFTone = (digit: string) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const context = audioContextRef.current;
      if (context.state === "suspended") {
        context.resume();
      }

      const osc1 = context.createOscillator();
      const osc2 = context.createOscillator();
      const gain = context.createGain();

      const frequencies: Record<string, [number, number]> = {
        '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
        '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
        '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
        '*': [941, 1209], '0': [941, 1336], '#': [941, 1477]
      };

      if (frequencies[digit]) {
        const [f1, f2] = frequencies[digit];
        osc1.frequency.value = f1;
        osc2.frequency.value = f2;

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(context.destination);

        gain.gain.setValueAtTime(0.05, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);

        osc1.start();
        osc2.start();

        osc1.stop(context.currentTime + 0.15);
        osc2.stop(context.currentTime + 0.15);
      }
    } catch (e) {
      console.warn("AudioContext tone failed:", e);
    }
  };

  const handleSendDtmf = async (digit: string) => {
    if (!currentCall?.id || isSendingDtmf) return;
    setIsSendingDtmf(true);
    setCallOperationError(null);
    try {
      const response = await fetchApi("/api/telephony/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: currentCall.id, action: "dtmf", digit })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không gửi được phím DTMF tới tổng đài.");
    } catch (error) {
      setCallOperationError(error instanceof Error ? error.message : "Không gửi được phím DTMF tới tổng đài.");
    } finally {
      setIsSendingDtmf(false);
    }
  };

  const handleKeyPress = (digit: string) => {
    if (callState === "connected") {
      void handleSendDtmf(digit);
      return;
    }
    playDTMFTone(digit);
    if (callState === "idle" || callState === "failed") {
      setPhoneInput(prev => prev + digit);
    }
  };

  const triggerCall = async (phoneToCall: string, nameToCall?: string, dossierId?: string) => {
    if (!phoneToCall.trim()) return;
    if (!isConnected || telephonyMode === "unconfigured") {
      setCallOperationError("Tổng đài chưa được cấu hình; chưa có cuộc gọi nào được thực hiện.");
      return;
    }
    setCallState("dialing");
    setCallOperationError(null);
    try {
      if (connectionFailureSim && telephonyMode === "simulation") throw new Error("Lỗi tổng đài mô phỏng được bật.");
      const response = await fetchApi("/api/telephony/click-to-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneToCall, name: nameToCall, dossierId })
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.session) throw new Error(result.error || "Tổng đài chưa xác nhận cuộc gọi.");
      const initialState = getInitialCallUiState(result.session.status);
      if (initialState === "idle") {
        setCurrentCall(null);
        setCallState("idle");
        setCallOperationError(language === "vi" ? "Tổng đài đã kết thúc cuộc gọi trước khi kết nối." : "The gateway ended the call before it connected.");
        return;
      }
      setCurrentCall({ ...result.session, id: String(result.session.id) });
      setCallState(initialState);
    } catch (error) {
      setCallState("failed");
      setCurrentCall(null);
      setCallOperationError(error instanceof Error ? error.message : "Không thể khởi tạo cuộc gọi.");
    }
  };

  const handleDial = () => {
    triggerCall(phoneInput, initialName);
  };

  const handleHangup = async () => {
    if (!currentCall?.id) {
      setCallState("idle");
      setCurrentCall(null);
      return;
    }
    try {
      const response = await fetchApi("/api/telephony/hangup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: currentCall.id })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể kết thúc cuộc gọi.");
      if (!result.pending) {
        setCallState("idle");
        setCurrentCall(null);
        setIsMuted(false);
        setIsOnHold(false);
        if (currentCall.dossierId) window.dispatchEvent(new CustomEvent("yeastar-call-ended", { detail: { dossierId: currentCall.dossierId } }));
      }
    } catch (error) {
      setCallOperationError(error instanceof Error ? error.message : "Không thể kết thúc cuộc gọi.");
    }
  };

  const handleCallControl = async (
    action: "answer" | "decline" | "mute" | "unmute" | "hold" | "resume"
  ): Promise<"confirmed" | "pending" | "ended" | null> => {
    if (!currentCall?.id) return null;
    try {
      setCallOperationError(null);
      const response = await fetchApi("/api/telephony/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: currentCall.id, action })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Tổng đài chưa xác nhận thao tác.");
      return getCallControlOutcome(
        action,
        Boolean(result.pending),
        result.call?.status ?? result.status ?? result.data?.status
      );
    } catch (error) {
      setCallOperationError(error instanceof Error ? error.message : "Không thể điều khiển cuộc gọi.");
      return null;
    }
  };

  const handleDeclineIncoming = async () => {
    const outcome = await handleCallControl("decline");
    if (outcome === "ended") {
      setCallState("idle");
      setCurrentCall(null);
      setIsMuted(false);
      setIsOnHold(false);
      if (currentCall?.dossierId) window.dispatchEvent(new CustomEvent("yeastar-call-ended", { detail: { dossierId: currentCall.dossierId } }));
    }
  };

  const handleAcceptIncoming = async () => {
    const outcome = await handleCallControl("answer");
    if (outcome === "confirmed") {
      setCallState("connected");
    } else if (outcome === "ended") {
      setCallState("idle");
      setCurrentCall(null);
      setIsMuted(false);
      setIsOnHold(false);
      setCallOperationError(language === "vi" ? "Cuộc gọi đã kết thúc trước khi được trả lời." : "The call ended before it could be answered.");
    }
  };

  const triggerSimulatedIncoming = async () => {
    if (callState !== "idle" || telephonyMode !== "simulation") return;
    try {
      const response = await fetchApi("/api/telephony/simulate-incoming", { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể tạo cuộc gọi mô phỏng.");
      setCurrentCall({ ...result.call, id: String(result.call.id) });
      setCallState("incoming");
    } catch (error) {
      setCallOperationError(error instanceof Error ? error.message : "Không thể tạo cuộc gọi mô phỏng.");
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Filter logs based on logged-in user role
  // Consultants can only see their own logs; Directors/Admins see all logs (this is done in the dashboard, but here we show user's own logs)
  const isDirector = user && ["admin", "director", "deputyDirector", "controller", "prosecutor"].includes(mapRoleToDb(user.role));
  const activeUserLogs = callLogs.filter(log => {
    if (isDirector) return true; // Director can see everything
    return log.staffName === (user?.name || "Luật sư Lê Ánh Dương") || log.staffName === "Trợ lý Pháp lý Vũ Nam" || !log.staffName;
  });

  const filteredLogs = activeUserLogs.filter(log => 
    log.name.toLowerCase().includes(searchLog.toLowerCase()) ||
    log.phone.includes(searchLog)
  );

  const subLabels: Record<string, string> = {
    "1": "",
    "2": "ABC",
    "3": "DEF",
    "4": "GHI",
    "5": "JKL",
    "6": "MNO",
    "7": "PQRS",
    "8": "TUV",
    "9": "WXYZ",
    "*": "",
    "0": "+",
    "#": "",
  };

  return (
    <div className="w-[335px] bg-[#f8fafc] text-[#1e293b] rounded-3xl border border-slate-200/80 shadow-2xl flex flex-col h-[540px] overflow-hidden select-none font-sans transition-all duration-300">
      {callOperationError && <div role="alert" className="px-3 py-2 bg-rose-50 text-rose-800 border-b border-rose-200 text-[10px]">{callOperationError}</div>}
      {/* Softphone Header */}
      <div className="px-4 py-3 bg-[#f1f5f9] border-b border-slate-200/60 flex items-center justify-between shrink-0 drag-handle cursor-move">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-150 flex items-center justify-center">
            <Phone className="text-emerald-600 animate-pulse" size={15} />
          </div>
          <div className="text-left">
            <h4 className="font-extrabold text-xs tracking-wider text-[#1e293b] uppercase">Yeastar Softphone</h4>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-emerald-500 animate-pulse" : "bg-red-500"}`}></span>
              <span className="text-[10px] text-slate-500 font-semibold">
                {telephonyMode === "gateway"
                  ? (language === "vi" ? "Đã cấu hình gateway" : "Gateway configured")
                  : telephonyMode === "simulation"
                    ? (language === "vi" ? "Đang bật mô phỏng" : "Simulation enabled")
                    : (language === "vi" ? "Chưa cấu hình gateway" : "Gateway not configured")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Settings button */}
          <button 
            onClick={() => setShowSettings(!showSettings)}
            className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-500 hover:text-[#1e293b] transition-colors cursor-pointer"
            title={language === "vi" ? "Cấu hình tổng đài" : "PBX Settings"}
          >
            <Settings size={14} className="stroke-[2.5]" />
          </button>
          
          {/* Incoming Call Tester */}
          {callState === "idle" && telephonyMode === "simulation" && (
            <button 
              onClick={triggerSimulatedIncoming}
              className="px-2 py-1 bg-[#fef3c7] hover:bg-[#fde68a] text-[#b45309] rounded-md text-[9px] font-extrabold tracking-wider uppercase transition-all duration-200 cursor-pointer active:scale-95 shadow-xs"
              title={language === "vi" ? "Thử nghiệm cuộc gọi đến" : "Test Incoming Call"}
            >
              Test In
            </button>
          )}

          {onClose && (
            <button 
              onClick={onClose} 
              className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Advanced Settings View */}
      {showSettings ? (
        <div className="flex-1 bg-white p-4 overflow-y-auto flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-4">
              <h5 className="font-extrabold text-[11px] text-emerald-600 uppercase tracking-widest flex items-center gap-1.5">
                <Database size={13} />
                {language === "vi" ? "Cấu hình tổng đài Yeastar" : "Yeastar PBX Credentials"}
              </h5>
              <button onClick={() => setShowSettings(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={14} />
              </button>
            </div>
            
            <div className="space-y-3.5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-bold text-slate-700">{language === "vi" ? "Gateway do máy chủ quản lý" : "Gateway managed by server"}</p>
                <p className="mt-1 text-slate-500">
                  {telephonyMode === "gateway"
                    ? (language === "vi" ? "Đã khai báo endpoint; trạng thái từng cuộc gọi chỉ cập nhật theo phản hồi/callback tổng đài." : "Endpoint is configured; call states update only from gateway responses and callbacks.")
                    : telephonyMode === "simulation"
                      ? (language === "vi" ? "Chế độ mô phỏng đang bật trong cấu hình server." : "Server-side simulation mode is enabled.")
                      : (language === "vi" ? "Chưa cấu hình. Thêm TELEPHONY_GATEWAY_URL và secret vào môi trường server." : "Not configured. Set TELEPHONY_GATEWAY_URL and secrets in server environment.")}
                </p>
              </div>
              {telephonyMode === "simulation" && (
              <div className="p-3 bg-[#f8fafc] rounded-2xl border border-slate-100 space-y-1.5">
                <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-widest">Simulation test</span>
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input 
                    type="checkbox" 
                    checked={connectionFailureSim}
                    onChange={e => setConnectionFailureSim(e.target.checked)}
                    className="rounded bg-white border-slate-300 text-emerald-600 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700">{language === "vi" ? "Báo lỗi đàm thoại tổng đài" : "Simulate Call Failure"}</span>
                </label>
                <p className="text-[10px] text-slate-400 leading-normal">
                  Chỉ tác động tới phiên mô phỏng; không gửi yêu cầu tới khách hàng hoặc tổng đài.
                </p>
              </div>
              )}
            </div>
          </div>

          <button 
            onClick={() => setShowSettings(false)}
            className="w-full mt-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all shadow-md shadow-emerald-100 flex items-center justify-center gap-2 cursor-pointer text-xs active:scale-[0.98]"
          >
            <Check size={14} className="stroke-[3]" />
            <span>{language === "vi" ? "Đóng" : "Close"}</span>
          </button>
        </div>
      ) : (
        /* Main Panel - Phone Interface */
        <div className="flex-1 flex flex-col overflow-hidden bg-white">
          {callState !== "idle" ? (
            /* Active Call Screen */
            <div className="flex-1 p-5 flex flex-col justify-between bg-white text-slate-800 overflow-y-auto">
              <div className="text-center space-y-4 py-3">
                <div className="relative inline-block mx-auto">
                  <div className="w-20 h-20 rounded-full bg-[#f8fafc] border border-slate-100 flex items-center justify-center shadow-lg">
                    {callState === "incoming" ? (
                      <PhoneIncoming className="text-emerald-600 animate-bounce" size={28} />
                    ) : (
                      <PhoneCall className="text-[#1d3557] animate-pulse" size={28} />
                    )}
                  </div>
                  {(callState === "ringing" || callState === "incoming") && (
                    <>
                      <div className="absolute inset-0 rounded-full border-2 border-emerald-500/40 animate-ping opacity-25"></div>
                      <div className="absolute -inset-2 rounded-full border border-emerald-500/20 animate-ping opacity-15"></div>
                    </>
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="font-black text-base text-[#1d3557] truncate max-w-[240px] mx-auto tracking-tight">{currentCall?.name}</h3>
                  <p className="text-slate-400 text-xs font-mono tracking-wider font-semibold">{currentCall?.phone}</p>
                  
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <span className={`text-[9px] font-extrabold px-2.5 py-0.5 rounded-full border tracking-wider uppercase ${
                      callState === "failed" ? "bg-red-50 text-red-600 border-red-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}>
                      {callState === "dialing" && (language === "vi" ? "Đang kết nối Yeastar..." : "Connecting...")}
                      {callState === "ringing" && (language === "vi" ? "Đang đổ chuông..." : "Ringing...")}
                      {callState === "connected" && (language === "vi" ? "Đang đàm thoại" : "In Call")}
                      {callState === "incoming" && (language === "vi" ? "Cuộc gọi đến..." : "Incoming...")}
                      {callState === "failed" && (language === "vi" ? "Lỗi đàm thoại" : "Failed")}
                    </span>
                  </div>

                  {callState === "connected" && (
                    <div className="text-2xl font-black font-mono tracking-widest text-[#1d3557] pt-2">
                      {formatDuration(callDuration)}
                    </div>
                  )}
                </div>
              </div>

              {/* Dynamic Soundwave Graphics when connected */}
              {callState === "connected" && (
                <div className="flex items-center justify-center gap-1.5 py-3 h-11 bg-slate-50 rounded-2xl border border-slate-100/80 max-w-[220px] mx-auto w-full shadow-inner">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((val) => (
                    <div 
                      key={val}
                      className="w-1 bg-[#10b981] rounded-full transition-all duration-300"
                      style={{ 
                       height: isMuted || isOnHold ? "3px" : `${Math.floor(Math.random() * 26) + 6}px`,
                       animation: isMuted || isOnHold ? "none" : `bounce 0.8s ease-in-out infinite alternate ${val * 0.08}s`
                      }}
                    ></div>
                  ))}
                </div>
              )}

              <div className="my-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
                {language === "vi"
                  ? "Bóc băng, ghi âm và chấm tuân thủ chỉ hiển thị khi tổng đài gửi dữ liệu thực."
                  : "Transcription, recording, and compliance scoring appear only when supplied by the gateway."}
              </div>

              {/* Action buttons (Mute, Hold, Record) */}
              {callState === "connected" && (
                <div className="grid grid-cols-3 gap-2.5 py-1 shrink-0">
                  <button 
                    onClick={async () => {
                      if ((await handleCallControl(isMuted ? "unmute" : "mute")) === "confirmed") setIsMuted((value) => !value);
                    }}
                    className={`p-2 rounded-xl flex flex-col items-center gap-1 transition-all cursor-pointer ${isMuted ? "bg-red-50 text-red-600 border border-red-150 shadow-xs" : "hover:bg-slate-50 text-[#1d3557] border border-slate-100"}`}
                  >
                    {isMuted ? <MicOff size={15} /> : <Mic size={15} />}
                    <span className="text-[9px] font-black tracking-wide uppercase">{language === "vi" ? "Tắt tiếng" : "Mute"}</span>
                  </button>
                  
                  <button 
                    onClick={async () => {
                      if ((await handleCallControl(isOnHold ? "resume" : "hold")) === "confirmed") setIsOnHold((value) => !value);
                    }}
                    className={`p-2 rounded-xl flex flex-col items-center gap-1 transition-all cursor-pointer ${isOnHold ? "bg-amber-50 text-amber-600 border border-amber-150 shadow-xs" : "hover:bg-slate-50 text-[#1d3557] border border-slate-100"}`}
                  >
                    {isOnHold ? <Pause size={15} /> : <Play size={15} />}
                    <span className="text-[9px] font-black tracking-wide uppercase">{isOnHold ? (language === "vi" ? "Tiếp tục" : "Resume") : (language === "vi" ? "Chờ" : "Hold")}</span>
                  </button>

                  <button 
                    disabled={true}
                    className="p-2 rounded-xl flex flex-col items-center gap-1 bg-red-50 text-red-600 border border-red-100 cursor-not-allowed"
                    title={language === "vi" ? "Yêu cầu ghi âm tự động" : "Auto-recording"}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
                    <span className="text-[9px] font-black tracking-wide uppercase">{language === "vi" ? "Ghi âm AI" : "AI Rec"}</span>
                  </button>
                </div>
              )}

              {callState === "connected" && (
                <div className="mx-auto w-full max-w-[220px] shrink-0">
                  <p className="mb-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {language === "vi" ? "Bàn phím DTMF" : "In-call keypad"}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => handleKeyPress(digit)}
                        disabled={isSendingDtmf}
                        aria-label={`${language === "vi" ? "Gửi phím" : "Send digit"} ${digit}`}
                        className="h-9 rounded-lg border border-slate-200 bg-white font-mono text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                      >
                        {digit}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Accept / Decline / Hangup Controls */}
              <div className="flex justify-center gap-6 pt-3 pb-1 shrink-0">
                {callState === "incoming" ? (
                  <>
                    <button 
                      onClick={handleDeclineIncoming}
                      className="w-11 h-11 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center text-white shadow-lg transition-transform active:scale-90 cursor-pointer"
                      title={language === "vi" ? "Từ chối" : "Decline"}
                    >
                      <PhoneOff size={18} />
                    </button>
                    <button 
                      onClick={handleAcceptIncoming}
                      className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center text-white shadow-lg transition-transform active:scale-90 animate-bounce cursor-pointer"
                      title={language === "vi" ? "Nhận cuộc gọi" : "Answer"}
                    >
                      <Phone size={18} />
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={handleHangup}
                    className="w-11 h-11 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center text-white shadow-lg transition-transform active:scale-90 cursor-pointer"
                    title={language === "vi" ? "Gác máy" : "Hang Up"}
                  >
                    <PhoneOff size={18} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Standby Interface: Dialpad & Logs Tab */
            <div className="flex-1 flex flex-col overflow-hidden bg-white">
              {/* Tab Menu */}
              <div className="flex bg-[#f1f5f9] p-1 rounded-2xl mx-4 my-2.5 shrink-0 border border-slate-200/30">
                <button 
                  onClick={() => setActiveTab("dialer")}
                  className={`flex-1 py-1.5 text-xs font-black rounded-xl transition-all cursor-pointer ${activeTab === "dialer" ? "bg-white text-emerald-600 shadow-sm border border-slate-100" : "text-slate-500 hover:text-slate-800"}`}
                >
                  {language === "vi" ? "Bàn phím" : "Dialer"}
                </button>
                <button 
                  onClick={() => setActiveTab("logs")}
                  className={`flex-1 py-1.5 text-xs font-black rounded-xl transition-all cursor-pointer ${activeTab === "logs" ? "bg-white text-emerald-600 shadow-sm border border-slate-100" : "text-slate-500 hover:text-slate-800"}`}
                >
                  {language === "vi" ? "Lịch sử cuộc gọi" : "Call Logs"}
                </button>
              </div>

              {activeTab === "dialer" ? (
                /* Dialer screen */
                <div className="flex-1 px-4 pb-4 pt-1 flex flex-col justify-between overflow-y-auto">
                  <div>
                    {/* Dialed Number Display */}
                    <div className="bg-[#f8fafc] p-3.5 rounded-2xl border border-slate-200/60 flex items-center justify-between mb-2.5">
                      <input 
                        type="text" 
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value.replace(/[^\d*#]/g, ""))}
                        placeholder={language === "vi" ? "Nhập số hoặc chọn HS.." : "Dial a number..."}
                        className="bg-transparent border-none outline-none font-mono text-base font-bold text-slate-800 w-full tracking-widest placeholder-slate-400"
                      />
                      {phoneInput && (
                        <button 
                          onClick={() => setPhoneInput("")}
                          className="p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {/* Gateway mode */}
                    <div className="flex items-center justify-between px-1 mb-3 text-xs text-slate-400 font-semibold uppercase tracking-wider">
                      <span>{language === "vi" ? "Chế độ gateway:" : "Gateway mode:"}</span>
                      <span className="font-mono font-bold text-emerald-600 bg-emerald-50 border border-emerald-100/60 px-2 py-0.5 rounded-lg">
                        {telephonyMode}
                      </span>
                    </div>

                    {/* Number Pad Grid */}
                    <div className="grid grid-cols-3 gap-y-2 gap-x-4 max-w-[220px] mx-auto py-1 shrink-0">
                      {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((key) => (
                        <button
                          key={key}
                          onClick={() => handleKeyPress(key)}
                          className="w-12 h-12 md:w-[50px] md:h-[50px] rounded-full bg-white hover:bg-slate-50 active:bg-slate-150 flex flex-col items-center justify-center transition-all duration-100 border border-slate-150/50 active:scale-95 shadow-xs text-slate-700 cursor-pointer"
                        >
                          <span className="text-[17px] font-black leading-none">{key}</span>
                          {subLabels[key] && (
                            <span className="text-[7.5px] text-slate-400 font-extrabold tracking-widest uppercase mt-0.5 leading-none">
                              {subLabels[key]}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Start Call Button */}
                  <div className="flex justify-center pt-2 shrink-0">
                    <button 
                      onClick={handleDial}
                      disabled={!phoneInput.trim()}
                      className={`w-11 h-11 rounded-full flex items-center justify-center text-white shadow-md transition-all active:scale-90 ${phoneInput.trim() ? "bg-emerald-600 hover:bg-emerald-750 cursor-pointer shadow-emerald-100" : "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200/50"}`}
                      title={language === "vi" ? "Bắt đầu cuộc gọi" : "Call"}
                    >
                      <Phone size={18} className="fill-current" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Call Logs tab */
                <div className="flex-1 flex flex-col overflow-hidden px-4 pb-4 pt-1 text-left">
                  {/* Search Log Bar */}
                  <div className="relative mb-3 shrink-0">
                    <Search className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                    <input 
                      type="text" 
                      value={searchLog}
                      onChange={(e) => setSearchLog(e.target.value)}
                      placeholder={language === "vi" ? "Tìm số, tên cuộc gọi..." : "Search call logs..."}
                      className="w-full bg-[#f8fafc] border border-slate-200 text-xs rounded-xl pl-8 pr-3 py-2 text-slate-700 outline-none focus:ring-1 focus:ring-emerald-500/50 transition-all placeholder-slate-400/80 font-medium"
                    />
                  </div>

                  {/* Call logs list */}
                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 scrollbar-thin">
                    {filteredLogs.length > 0 ? (
                      filteredLogs.map((log) => (
                        <div key={log.id} className="p-3 bg-[#f8fafc] border border-slate-200/40 rounded-2xl flex flex-col gap-2.5 group transition-all duration-200 hover:bg-white hover:shadow-md">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${log.type === "missed" ? "bg-red-50 text-red-500 border-red-100/60" : "bg-emerald-50 text-emerald-600 border-emerald-100/60"}`}>
                                <Phone size={12} className="fill-current" />
                              </div>
                              <div className="min-w-0 text-left">
                                <h5 className="text-[11px] font-extrabold truncate text-slate-800 flex items-center">
                                  <span>{log.name}</span>
                                  {log.isViolated && (
                                    <span className="border border-red-200 bg-red-50 text-red-600 text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md ml-1.5 tracking-wider">
                                      Violated
                                    </span>
                                  )}
                                </h5>
                                <p className="text-[9px] text-slate-400 font-mono mt-0.5 font-bold tracking-wide">{log.phone}</p>
                              </div>
                            </div>

                            {/* Call back */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button 
                                onClick={() => {
                                  setPhoneInput(log.phone);
                                  setActiveTab("dialer");
                                  triggerCall(log.phone, log.name);
                                }}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50/50 rounded-lg transition-colors cursor-pointer"
                                title={language === "vi" ? "Gọi lại" : "Call Back"}
                              >
                                <PhoneCall size={11} />
                              </button>
                            </div>
                          </div>

                          {log.hasRecording && log.recordingUrl && (
                            <audio controls preload="none" src={log.recordingUrl} className="w-full">
                              {language === "vi" ? "Trình duyệt không phát được recording." : "This browser cannot play the recording."}
                            </audio>
                          )}

                          {/* Render only transcripts actually supplied by the gateway. */}
                          {log.isViolated && log.transcript && (
                            <div className="bg-[#f1f5f9]/60 p-2.5 border border-slate-200/40 rounded-xl text-left space-y-1.5 mt-0.5">
                              <span className="text-[9px] font-black text-slate-500 tracking-wide block uppercase">
                                {language === "vi" ? "Bản ghi lời thoại AI:" : "AI Voice Transcript:"}
                              </span>
                              <p className="text-[10px] text-slate-600 leading-relaxed font-sans whitespace-pre-line max-h-24 overflow-y-auto pr-1">
                                {log.transcript}
                              </p>
                              {log.violatedKeywords && log.violatedKeywords.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5 pt-1.5 border-t border-slate-200/30">
                                  <span className="text-[8px] font-extrabold text-red-600 flex items-center gap-0.5 mr-1">
                                    <ShieldAlert size={9} />
                                    {language === "vi" ? "Từ khóa cấm:" : "Flagged words:"}
                                  </span>
                                  {log.violatedKeywords.map((k, i) => (
                                    <span key={i} className="bg-red-50 text-red-600 text-[8px] px-2 py-0.5 rounded border border-red-200/80 font-black tracking-wider uppercase">
                                      {k}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[9px] text-slate-400 border-t border-slate-100/80 pt-2 font-medium">
                            <span className="font-mono flex items-center gap-1 font-semibold">
                              <Clock size={10} />
                              {log.timestamp}
                            </span>
                            {log.duration > 0 && (
                              <span className="font-mono bg-slate-200/50 text-slate-600 px-1.5 py-0.5 rounded-lg font-bold">
                                {formatDuration(log.duration)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="h-40 flex flex-col items-center justify-center text-slate-400 space-y-2 text-xs">
                        <Clock size={20} />
                        <span>{language === "vi" ? "Chưa có cuộc gọi nào" : "No call logs yet"}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
