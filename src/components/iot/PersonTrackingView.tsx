import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Camera, MapPin, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { api } from "../../lib/api";

interface PersonTrackEvent {
  id: number;
  device_id: string;
  location: string | null;
  track_id: string;
  event_type: "entered" | "moved" | "exited";
  confidence: number | null;
  center_x: number | null;
  center_y: number | null;
  observed_at: string;
  expires_at: string;
}

interface PersonTrackingViewProps {
  language: "vi" | "en";
}

export function PersonTrackingView({ language }: PersonTrackingViewProps) {
  const [events, setEvents] = useState<PersonTrackEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await api.req("/api/iot/person-tracks");
      if (!result?.success || !Array.isArray(result.events)) {
        throw new Error(result?.message || "Dữ liệu tracking không hợp lệ.");
      }
      setEvents(result.events as PersonTrackEvent[]);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 10_000);
    return () => window.clearInterval(intervalId);
  }, [refresh]);

  const activeTrackCount = useMemo(() => {
    const latestByTrack = new Map<string, PersonTrackEvent>();
    for (const event of events) {
      const key = `${event.device_id}:${event.track_id}`;
      if (!latestByTrack.has(key)) latestByTrack.set(key, event);
    }
    const now = Date.now();
    return [...latestByTrack.values()].filter((event) => {
      const ageMs = now - Date.parse(event.observed_at);
      return event.event_type !== "exited" && ageMs >= -5 * 60 * 1000 && ageMs <= 60 * 1000;
    }).length;
  }, [events]);

  const trackedZones = useMemo(() => new Set(events.map((event) => event.location).filter(Boolean)).size, [events]);
  const isVietnamese = language === "vi";
  const eventLabel = (eventType: PersonTrackEvent["event_type"]) => {
    if (eventType === "entered") return isVietnamese ? "Vào vùng" : "Entered";
    if (eventType === "exited") return isVietnamese ? "Rời vùng" : "Exited";
    return isVietnamese ? "Đang di chuyển" : "Moving";
  };

  return (
    <section className="space-y-5" aria-labelledby="iot-person-tracking-title">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm">
        <div>
          <h2 id="iot-person-tracking-title" className="flex items-center gap-2 text-lg font-bold text-[#123447]">
            <Users className="h-5 w-5 text-indigo-400" />
            {isVietnamese ? "Theo dõi người trong khu vực" : "People tracking by zone"}
          </h2>
          <p className="mt-1 text-xs text-[#5d7380]">
            {isVietnamese
              ? "Nhận sự kiện từ camera/tracker đã đăng ký; không lưu ảnh hoặc dữ liệu khuôn mặt."
              : "Receives events from registered cameras/trackers; images and face data are not stored."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#d6e7e5] px-3 py-2 text-xs font-semibold text-[#123447] hover:border-indigo-500 hover:bg-[#edf7f5] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {isVietnamese ? "Làm mới" : "Refresh"}
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#d6e7e5] bg-white p-4 shadow-sm">
          <p className="text-xs text-[#5d7380]">{isVietnamese ? "Track hoạt động (≤ 60 giây)" : "Active tracks (≤ 60 sec)"}</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-[#123447]">
            <Users className="h-5 w-5 text-sky-400" />{activeTrackCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#d6e7e5] bg-white p-4 shadow-sm">
          <p className="text-xs text-[#5d7380]">{isVietnamese ? "Vùng có dữ liệu" : "Zones reporting"}</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-[#123447]">
            <MapPin className="h-5 w-5 text-emerald-400" />{trackedZones}
          </p>
        </div>
        <div className="rounded-xl border border-[#d6e7e5] bg-white p-4 shadow-sm">
          <p className="text-xs text-[#5d7380]">{isVietnamese ? "Sự kiện còn hạn" : "Unexpired events"}</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-[#123447]">
            <Activity className="h-5 w-5 text-amber-400" />{events.length}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#d6e7e5] bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-[#d6e7e5] px-5 py-4">
          <Camera className="h-4 w-4 text-indigo-400" />
          <h3 className="font-semibold text-[#123447]">{isVietnamese ? "Sự kiện tracker gần đây" : "Recent tracker events"}</h3>
          <span className="ml-auto text-[11px] text-slate-500">24h TTL</span>
        </div>
        {error ? (
          <p role="alert" className="p-5 text-sm text-rose-700">{error}</p>
        ) : events.length === 0 && !loading ? (
          <p className="p-8 text-center text-sm text-slate-500">
            {isVietnamese
              ? "Chưa có dữ liệu. Cần camera/edge tracker gửi sự kiện vào API tracking."
              : "No tracking data yet. A camera/edge tracker must send events to the tracking API."}
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {events.map((event) => (
              <article key={event.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className={`h-2 w-2 rounded-full ${event.event_type === "exited" ? "bg-slate-500" : "bg-emerald-400"}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-100">{eventLabel(event.event_type)} · {event.track_id}</p>
                  <p className="mt-1 text-xs text-[#5d7380]">
                    {event.location || event.device_id} · {new Date(event.observed_at).toLocaleString(isVietnamese ? "vi-VN" : "en-US")}
                  </p>
                </div>
                {event.confidence !== null && (
                  <span className="text-xs text-slate-600">{Math.round(event.confidence * 100)}%</span>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-5 text-emerald-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        {isVietnamese
          ? "Mã track chỉ là định danh giả danh tạm thời, không xác nhận danh tính nhân viên. Sự kiện tự hết hạn sau 24 giờ; chỉ quản trị viên/điều phối được xem. Nhận diện khuôn mặt chưa được kết nối trong luồng này."
          : "Track IDs are temporary pseudonyms and do not identify employees. Events expire after 24 hours and are restricted to administrators/controllers. Face recognition is not connected to this flow."}
      </p>
    </section>
  );
}
