import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export default function AppUpdatePrompt() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || (window as any).Capacitor?.isNativePlatform?.()) return;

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
