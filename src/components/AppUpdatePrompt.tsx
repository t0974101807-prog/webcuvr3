import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Browser } from "@capacitor/browser";
import { summarizeReleaseNotes } from "../modules/system/releaseManagement";
import { fetchApi } from "../utils/api";
import { isTauriApp } from "../utils/tauriRuntime";

type NativePlatform = "ios" | "android" | "tauri";

interface NativeUpdate {
  version: string;
  summary: string;
  url: string | null;
  platform: NativePlatform;
  storeLinkConfigured: boolean;
}

function getNativePlatform(): NativePlatform | null {
  if (isTauriApp()) return "tauri";

  const capacitor = (window as Window & {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }).Capacitor;
  if (!capacitor?.isNativePlatform?.()) return null;

  const platform = capacitor.getPlatform?.();
  return platform === "ios" || platform === "android" ? platform : null;
}

export default function AppUpdatePrompt() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [nativeUpdate, setNativeUpdate] = useState<NativeUpdate | null>(null);
  const [updateLinkError, setUpdateLinkError] = useState("");

  useEffect(() => {
    const nativePlatform = getNativePlatform();
    if (nativePlatform) {
      let disposed = false;
      const checkForNativeUpdate = async () => {
        try {
          const query = new URLSearchParams({
            currentVersion: __APP_VERSION__,
            platform: nativePlatform,
          });
          const response = await fetchApi(`/api/system/releases/latest?${query}`);
          const payload = await response.json();
          if (!response.ok || payload?.success !== true) {
            throw new Error(payload?.error || `Không thể kiểm tra cập nhật (HTTP ${response.status}).`);
          }
          if (disposed || !payload.updateAvailable || !payload.latestRelease) return;

          setNativeUpdate({
            version: String(payload.latestRelease.tagName),
            summary: summarizeReleaseNotes(String(payload.latestRelease.body || "")),
            url: payload.storeUrl || (nativePlatform === "tauri" ? payload.downloadUrl : null),
            platform: nativePlatform,
            storeLinkConfigured: Boolean(payload.storeUrl),
          });
        } catch (error) {
          if (!disposed) console.error("Không thể kiểm tra phiên bản ứng dụng:", error);
        }
      };

      void checkForNativeUpdate();
      const checkTimer = window.setInterval(() => void checkForNativeUpdate(), 6 * 60 * 60 * 1000);
      return () => {
        disposed = true;
        window.clearInterval(checkTimer);
      };
    }

    if (!("serviceWorker" in navigator)) return;

    let disposed = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let registration: ServiceWorkerRegistration | null = null;
    const showUpdate = () => {
      if (!disposed && hadController) setUpdateAvailable(true);
      hadController = true;
    };
    const onControllerChange = () => showUpdate();

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker.ready.then(async (readyRegistration) => {
      if (disposed) return;
      registration = readyRegistration;
      registration.addEventListener("updatefound", () => {
        const installingWorker = registration?.installing;
        installingWorker?.addEventListener("statechange", () => {
          if (installingWorker.state === "installed" && navigator.serviceWorker.controller) showUpdate();
        });
      });
      try {
        await registration.update();
      } catch {
        // Offline or a transient network error should not interrupt the active app.
      }
    }).catch(() => undefined);

    const refreshTimer = window.setInterval(() => {
      registration?.update().catch(() => undefined);
    }, 5 * 60 * 1000);

    return () => {
      disposed = true;
      window.clearInterval(refreshTimer);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  if (nativeUpdate) {
    const actionLabel = nativeUpdate.storeLinkConfigured && nativeUpdate.platform === "ios"
      ? "Mở App Store"
      : nativeUpdate.storeLinkConfigured && nativeUpdate.platform === "android"
        ? "Mở Google Play"
        : "Tải bản cập nhật";

    return (
      <div className="fixed bottom-4 right-4 z-[100] w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-amber-300 bg-white p-4 text-sm text-slate-800 shadow-xl" role="status" aria-live="polite">
        <p className="font-bold">Có phiên bản {nativeUpdate.version}</p>
        <p className="mt-1 text-slate-600">{nativeUpdate.summary || "Bản cập nhật mới đã sẵn sàng."}</p>
        {nativeUpdate.url
          ? <a
              href={nativeUpdate.url}
              target="_blank"
              rel="noreferrer"
              onClick={async (event) => {
                if (nativeUpdate.platform !== "ios" && nativeUpdate.platform !== "android") return;
                event.preventDefault();
                setUpdateLinkError("");
                try {
                  await Browser.open({ url: event.currentTarget.href });
                } catch (error) {
                  console.error("Không thể mở cửa hàng ứng dụng:", error);
                  setUpdateLinkError("Không thể mở liên kết cập nhật. Vui lòng thử lại hoặc kiểm tra kết nối.");
                }
              }}
              className="mt-3 inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 font-semibold text-white hover:bg-slate-700"
            >
              {actionLabel} <ExternalLink size={15} />
            </a>
          : <p className="mt-3 text-xs text-amber-800">Chưa cấu hình liên kết cửa hàng ứng dụng để tải bản cập nhật.</p>}
        {updateLinkError && <p role="alert" className="mt-2 text-xs text-rose-700">{updateLinkError}</p>}
      </div>
    );
  }

  if (!updateAvailable) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 shadow-xl" role="status" aria-live="polite">
      <span className="min-w-0">Có bản cập nhật mới cho ứng dụng.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex shrink-0 items-center gap-2 rounded-md bg-slate-900 px-3 py-2 font-semibold text-white hover:bg-slate-700"
      >
        <RefreshCw size={15} />
        Tải lại
      </button>
    </div>
  );
}
