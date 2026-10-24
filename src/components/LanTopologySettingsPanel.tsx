import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, Plus, Router, Trash2 } from "lucide-react";
import { fetchApi } from "../utils/api";

interface ManagedLanDevice {
  id: string;
  name: string;
  host: string;
  port: number;
  communityConfigured: boolean;
}

interface LanDeviceSettingsResponse {
  success?: boolean;
  data?: {
    devices?: ManagedLanDevice[];
    encryptionReady?: boolean;
  };
  error?: string;
}

interface LanTopologySettingsPanelProps {
  language: "vi" | "en";
  onDeviceSaved: () => void;
}

export default function LanTopologySettingsPanel({
  language,
  onDeviceSaved,
}: LanTopologySettingsPanelProps) {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<ManagedLanDevice[]>([]);
  const [encryptionReady, setEncryptionReady] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("161");
  const [community, setCommunity] = useState("");
  const [error, setError] = useState<string | null>(null);

  const text = language === "vi" ? {
    title: "Kết nối thiết bị",
    description: "Thêm switch/router có bật SNMP v2c. Ứng dụng kiểm tra SNMP trước khi lưu và bắt đầu lấy dữ liệu.",
    name: "Tên thiết bị",
    host: "Địa chỉ IPv4 nội bộ",
    port: "Cổng SNMP/UDP",
    community: "Community chỉ-đọc",
    add: "Kiểm tra và thêm",
    checking: "Đang kiểm tra SNMP…",
    savedDevices: "Thiết bị đã liên kết",
    empty: "Chưa liên kết thiết bị nào.",
    savedSecret: "Community đã mã hóa ở máy chủ",
    remove: "Gỡ",
    removeFailed: "Không thể gỡ thiết bị.",
    addFailed: "Không thể thêm thiết bị.",
    encryptionRequired: "Cần cấu hình AI_SECRETS_ENCRYPTION_KEY dài 32 byte trên máy chủ trước khi lưu community.",
    security: "SNMP v2c gửi community không mã hóa qua UDP. Chỉ dùng trên mạng tin cậy; community được mã hóa khi lưu và không hiển thị lại.",
    failedConnection: "Không kết nối được thiết bị. Kiểm tra IP, cổng UDP, community chỉ-đọc và quyền SNMP.",
  } : {
    title: "Connect a device",
    description: "Add a switch/router with SNMP v2c enabled. The app verifies SNMP before saving and starting polling.",
    name: "Device name",
    host: "Private IPv4 address",
    port: "SNMP/UDP port",
    community: "Read-only community",
    add: "Check and add",
    checking: "Checking SNMP…",
    savedDevices: "Linked devices",
    empty: "No devices are linked yet.",
    savedSecret: "Community encrypted on server",
    remove: "Remove",
    removeFailed: "Unable to remove this device.",
    addFailed: "Unable to add this device.",
    encryptionRequired: "Set a 32-byte AI_SECRETS_ENCRYPTION_KEY on the server before saving a community.",
    security: "SNMP v2c sends the community unencrypted over UDP. Use only on a trusted network; it is encrypted at rest and never shown again.",
    failedConnection: "Could not connect. Check the IP, UDP port, read-only community, and device SNMP permissions.",
  };

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void (async () => {
      setLoadingSettings(true);
      try {
        const response = await fetchApi("/api/system/lan-topology/devices", { signal: controller.signal });
        if (response.status === 401 || response.status === 403) {
          if (active) setAuthorized(false);
          return;
        }
        const result = await response.json() as LanDeviceSettingsResponse;
        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.error || text.addFailed);
        }
        if (!active) return;
        setDevices(result.data.devices ?? []);
        setEncryptionReady(result.data.encryptionReady === true);
        setAuthorized(true);
        setError(null);
      } catch (caughtError) {
        if (!active || controller.signal.aborted) return;
        setAuthorized(false);
        setError(caughtError instanceof Error ? caughtError.message : text.addFailed);
      } finally {
        if (active) setLoadingSettings(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [language]);

  if (authorized === false && !error) return null;
  if (authorized === null && loadingSettings) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500" role="status">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        {language === "vi" ? "Đang tải cấu hình thiết bị…" : "Loading device settings…"}
      </div>
    );
  }
  if (authorized === false && error) {
    return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  }

  const handleAddDevice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetchApi("/api/system/lan-topology/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, host, port: Number(port), community }),
      });
      const result = await response.json() as {
        success?: boolean;
        code?: string;
        data?: ManagedLanDevice;
        error?: string;
      };
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.code === "SNMP_DEVICE_UNREACHABLE"
          ? text.failedConnection
          : result.error || text.addFailed);
      }
      setDevices((current) => [...current, result.data!]);
      setName("");
      setHost("");
      setPort("161");
      setCommunity("");
      onDeviceSaved();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : text.addFailed);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    setRemovingId(deviceId);
    setError(null);
    try {
      const response = await fetchApi(`/api/system/lan-topology/devices/${encodeURIComponent(deviceId)}`, {
        method: "DELETE",
      });
      const result = await response.json() as { success?: boolean; error?: string };
      if (!response.ok || !result.success) throw new Error(result.error || text.removeFailed);
      setDevices((current) => current.filter((device) => device.id !== deviceId));
      onDeviceSaved();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : text.removeFailed);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="lan-device-settings-title">
      <header>
        <div className="flex items-center gap-2 text-sky-700">
          <Router size={17} aria-hidden="true" />
          <h3 id="lan-device-settings-title" className="text-base font-bold text-slate-900">{text.title}</h3>
        </div>
        <p className="mt-1 text-sm leading-6 text-slate-600">{text.description}</p>
      </header>

      {!encryptionReady && (
        <div role="alert" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 shrink-0" size={17} aria-hidden="true" />
          <p>{text.encryptionRequired}</p>
        </div>
      )}

      <form onSubmit={handleAddDevice} className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-semibold text-slate-700">
          <span>{text.name}</span>
          <input
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-slate-700">
          <span>{text.host}</span>
          <input
            required
            type="text"
            inputMode="decimal"
            pattern="(?:10\\.(?:\\d{1,3}\\.){2}\\d{1,3}|172\\.(?:1[6-9]|2\\d|3[01])\\.(?:\\d{1,3}\\.)\\d{1,3}|192\\.168\\.(?:\\d{1,3}\\.)\\d{1,3})"
            placeholder="192.168.1.2"
            value={host}
            onChange={(event) => setHost(event.target.value)}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-normal outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-slate-700">
          <span>{text.port}</span>
          <input
            required
            type="number"
            min={1}
            max={65535}
            value={port}
            onChange={(event) => setPort(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </label>
        <label className="space-y-1 text-sm font-semibold text-slate-700">
          <span>{text.community}</span>
          <input
            required
            type="password"
            maxLength={255}
            value={community}
            onChange={(event) => setCommunity(event.target.value)}
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={saving || !encryptionReady}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {saving ? text.checking : text.add}
          </button>
          <p className="text-xs leading-5 text-slate-500">{text.security}</p>
        </div>
      </form>

      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

      <div className="border-t border-slate-100 pt-4">
        <h4 className="text-sm font-bold text-slate-800">{text.savedDevices}</h4>
        {devices.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{text.empty}</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {devices.map((device) => (
              <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{device.name}</p>
                  <p className="font-mono text-xs text-slate-500">{device.host}:{device.port}</p>
                  <p className="mt-1 text-xs text-emerald-700">
                    {device.communityConfigured ? text.savedSecret : text.encryptionRequired}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveDevice(device.id)}
                  disabled={saving || removingId !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-700 disabled:opacity-50"
                >
                  {removingId === device.id
                    ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    : <Trash2 size={14} aria-hidden="true" />}
                  {text.remove}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
