export const TAURI_LICENSE_REQUIRED_EVENT = "anhduong:license-required";

const INSTALLATION_ID_STORAGE_KEY = "anhduong_license_installation_id";
const LICENSE_TOKEN_STORAGE_KEY = "anhduong_license_token";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCapacitorApp(): boolean {
  if (typeof window === "undefined") return false;
  if (window.location?.protocol === "capacitor:") return true;

  const capacitorWindow = window as Window & {
    Capacitor?: {
      getPlatform?: () => string;
      isNativePlatform?: () => boolean;
    };
  };
  const capacitor = capacitorWindow.Capacitor;
  if (typeof capacitor?.isNativePlatform === "function") {
    return capacitor.isNativePlatform();
  }
  if (typeof capacitor?.getPlatform === "function") {
    return capacitor.getPlatform() !== "web";
  }
  return false;
}

export function isTauriApp(): boolean {
  if (typeof window === "undefined") return false;
  const tauriWindow = window as Window & { __TAURI_INTERNALS__?: object };
  return Boolean(
    tauriWindow.__TAURI_INTERNALS__
    || window.location?.protocol === "tauri:"
    || window.location?.hostname === "tauri.localhost"
  );
}

export function getInstallationId(): string {
  const existing = localStorage.getItem(INSTALLATION_ID_STORAGE_KEY);
  if (existing && UUID_PATTERN.test(existing)) return existing;

  const installationId = crypto.randomUUID();
  localStorage.setItem(INSTALLATION_ID_STORAGE_KEY, installationId);
  return installationId;
}

export function storeLicenseToken(token: string): void {
  localStorage.setItem(LICENSE_TOKEN_STORAGE_KEY, token);
}

export function clearLicenseToken(): void {
  localStorage.removeItem(LICENSE_TOKEN_STORAGE_KEY);
}

export function readLicenseToken(): string | null {
  return localStorage.getItem(LICENSE_TOKEN_STORAGE_KEY);
}
