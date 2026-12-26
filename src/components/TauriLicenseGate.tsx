import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { AlertCircle, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { fetchApi } from "../utils/api";
import {
  clearLicenseToken,
  getInstallationId,
  isTauriApp,
  storeLicenseToken,
  TAURI_LICENSE_REQUIRED_EVENT,
} from "../utils/tauriRuntime";

interface LicenseStatus {
  activated: boolean;
  kind?: "trial" | "license";
  startsAt?: string;
  endsAt?: string;
  trialAvailable: boolean;
  trialExpired: boolean;
}

interface TauriLicenseGateProps {
  children: ReactNode;
}

function getErrorMessage(result: unknown, fallback: string): string {
  if (result && typeof result === "object" && "error" in result && typeof result.error === "string") {
    return result.error;
  }
  return fallback;
}

function formatDate(value?: string): string {
  if (!value) return "Không thời hạn";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
}

export default function TauriLicenseGate({ children }: TauriLicenseGateProps) {
  const tauriApp = isTauriApp();
  const [installationId, setInstallationId] = useState("");
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [licenseToken, setLicenseToken] = useState("");
  const [isLoading, setIsLoading] = useState(tauriApp);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const refreshStatus = useCallback(async () => {
    if (!tauriApp) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const id = getInstallationId();
      setInstallationId(id);
      const response = await fetchApi(`/api/licensing/status?installationId=${encodeURIComponent(id)}`);
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(getErrorMessage(result, "Không thể kiểm tra trạng thái bản quyền."));
      }

      if (typeof result.licenseToken === "string") {
        storeLicenseToken(result.licenseToken);
      } else {
        clearLicenseToken();
      }
      setStatus(result as LicenseStatus);
    } catch (requestError) {
      setStatus(null);
      setError(requestError instanceof Error ? requestError.message : "Không thể kết nối máy chủ bản quyền.");
    } finally {
      setIsLoading(false);
    }
  }, [tauriApp]);

  useEffect(() => {
    void refreshStatus();
    const handleLicenseRequired = () => {
      clearLicenseToken();
      setStatus(null);
      void refreshStatus();
    };
    window.addEventListener(TAURI_LICENSE_REQUIRED_EVENT, handleLicenseRequired);
    return () => window.removeEventListener(TAURI_LICENSE_REQUIRED_EVENT, handleLicenseRequired);
  }, [refreshStatus]);

  const submitLicenseAction = async (endpoint: "/trial" | "/activate", token?: string) => {
    setIsSubmitting(true);
    setError("");
    try {
      const id = installationId || getInstallationId();
      setInstallationId(id);
      const response = await fetchApi(`/api/licensing${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installationId: id, ...(token ? { licenseToken: token } : {}) }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success || typeof result.licenseToken !== "string") {
        throw new Error(getErrorMessage(result, "Không thể kích hoạt bản quyền."));
      }
      storeLicenseToken(result.licenseToken);
      setStatus(result as LicenseStatus);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể kết nối máy chủ bản quyền.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!licenseToken.trim()) {
      setError("Vui lòng dán mã giấy phép.");
      return;
    }
    void submitLicenseAction("/activate", licenseToken.trim());
  };

  if (!tauriApp || status?.activated) return <>{children}</>;

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 flex items-center justify-center">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-white p-7 text-slate-900 shadow-2xl sm:p-9">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-900 text-amber-300">
          <ShieldCheck size={30} />
        </div>
        <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-teal-800">Ánh Dương Law</p>
        <h1 className="mt-2 text-center font-serif text-2xl font-bold">Kích hoạt bản quyền</h1>
        <p className="mt-2 text-center text-sm leading-6 text-slate-600">
          Gửi mã cài đặt cho quản trị viên để nhận giấy phép. Sau khi kích hoạt, ứng dụng có thể hoạt động ngoại tuyến.
        </p>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" /> Đang kiểm tra giấy phép...
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" className="mt-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {status?.trialExpired && !status.activated && (
              <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                Thời gian dùng thử đã kết thúc. Vui lòng nhập mã giấy phép để tiếp tục.
              </p>
            )}
            <form onSubmit={handleActivate} className="mt-6 space-y-3">
              <div className="rounded-xl bg-slate-100 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-600">MÃ CÀI ĐẶT — gửi mã này cho quản trị viên</p>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={installationId}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(installationId)}
                    className="rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Sao chép
                  </button>
                </div>
              </div>
              <label htmlFor="desktop-license-token" className="block text-sm font-semibold">Mã giấy phép</label>
              <div className="relative">
                <KeyRound size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="desktop-license-token"
                  autoComplete="off"
                  spellCheck={false}
                  value={licenseToken}
                  onChange={(event) => setLicenseToken(event.target.value.trim())}
                  placeholder="Dán mã giấy phép được cấp tại đây"
                  className="w-full rounded-xl border border-slate-300 py-3 pl-11 pr-3 font-mono text-xs outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || !licenseToken.trim()}
                className="w-full rounded-xl bg-teal-900 px-4 py-3 font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? "Đang xác minh..." : "Kích hoạt giấy phép"}
              </button>
            </form>

            {(!status || status.trialAvailable) && (
              <div className="mt-5 border-t border-slate-200 pt-5">
                <p className="mb-3 text-center text-sm text-slate-600">
                  Chưa nhận được giấy phép? Bạn vẫn có thể dùng thử miễn phí 30 ngày. Cần kết nối máy chủ để đăng ký.
                </p>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void submitLicenseAction("/trial")}
                  className="w-full rounded-xl border border-teal-900 px-4 py-3 font-semibold text-teal-900 transition hover:bg-teal-50 disabled:opacity-50"
                >
                  {isSubmitting ? "Đang đăng ký dùng thử..." : "Chưa có key — dùng thử miễn phí 30 ngày"}
                </button>
              </div>
            )}
            {status?.kind === "trial" && (
              <p className="mt-4 text-center text-xs text-slate-500">
                Dùng thử đến {formatDate(status.endsAt)}.
              </p>
            )}
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={isSubmitting}
              className="mt-4 w-full text-sm text-slate-500 underline underline-offset-4 hover:text-slate-800"
            >
              Kiểm tra lại trạng thái
            </button>
          </>
        )}
      </section>
    </main>
  );
}
