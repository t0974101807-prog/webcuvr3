import { isCapacitorApp, isTauriApp, getInstallationId, readLicenseToken, TAURI_LICENSE_REQUIRED_EVENT } from "./tauriRuntime";

const isExpectedAuthProbe = (targetUrl: string): boolean => {
  const normalized = targetUrl.toLowerCase();
  return (
    normalized.includes('/api/auth/me') ||
    normalized.includes('/api/me') ||
    normalized.includes('/api/permissions/me') ||
    normalized.includes('/api/permissions')
  );
};

export const AUTH_SESSION_EXPIRED_EVENT = "legalos:auth-session-expired";

const publicAuthenticationEndpoints = new Set([
  "/api/login",
  "/api/auth/login",
  "/api/auth/auth/login",
  "/api/verify-device",
  "/api/auth/verify-device",
  "/api/auth/auth/verify-device",
  "/api/resend-device-code",
  "/api/auth/resend-device-code",
  "/api/auth/auth/resend-device-code",
  "/api/logout-all",
  "/api/auth/logout-all",
  "/api/auth/auth/logout-all",
]);

const isPublicAuthenticationRequest = (url: string, method = "GET"): boolean => {
  if (method.toUpperCase() !== "POST") return false;
  try {
    const pathname = new URL(url, "http://localhost").pathname.replace(/\/+$/, "") || "/";
    return publicAuthenticationEndpoints.has(pathname);
  } catch {
    return false;
  }
};

export const clearStoredAuthentication = (): void => {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("current_user");
    }
  } catch (error) {
    console.warn("Failed to clear expired authentication from localStorage:", error);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
  }
};

export function resolveApiUrl(url: string, apiBaseUrl?: string): string {
  if (!url.startsWith("/api/") && !url.startsWith("/public-ai/")) return url;

  const normalizedApiBaseUrl = apiBaseUrl?.trim();
  if (!normalizedApiBaseUrl) return url;

  const parsedBaseUrl = new URL(normalizedApiBaseUrl);
  if (parsedBaseUrl.protocol !== "http:" && parsedBaseUrl.protocol !== "https:") {
    throw new TypeError("VITE_API_BASE_URL must use HTTP or HTTPS.");
  }
  return new URL(url, parsedBaseUrl).toString();
}

const getSafeFallback = (targetUrl: string): any => {
  if (targetUrl.includes("/permissions")) {
    return {
      manageUsers: false,
      viewAllRecords: false,
      editAllRecords: false,
      deleteRecords: false,
      manageEvents: false,
      manageLegalDocs: false,
      manageFinance: false,
      manageWeb: false,
      viewEventHistory: false,
      viewReports: false,
      viewPersonalRecords: true,
      editPersonalRecords: true,
      readDocumentRegistry: false,
      createDocumentRegistryDraft: false,
      registerDocument: false,
      exportDocumentRegistry: false,
      manageDocumentTypes: false,
      requestDocumentEdit: false,
      approveDocumentEdit: false,
      editAuthorizedDocument: false,
      cancelRegisteredDocument: false,
    };
  }
  if (targetUrl.includes("/me")) {
    return { success: false, user: null };
  }
  if (targetUrl.includes("/unread-chats")) {
    return { unread: 0 };
  }
  if (
    targetUrl.includes("/record-types") ||
    targetUrl.includes("/clients") ||
    targetUrl.includes("/messages") ||
    targetUrl.includes("/services") ||
    targetUrl.includes("/legal-services") ||
    targetUrl.includes("/news") ||
    targetUrl.includes("/recruitment") ||
    targetUrl.includes("/team") ||
    targetUrl.includes("/users") ||
    targetUrl.includes("/live-threads") ||
    targetUrl.includes("/erp-records") ||
    targetUrl.includes("/cases") ||
    targetUrl.includes("/employees") ||
    targetUrl.includes("/monthly-payrolls") ||
    targetUrl.includes("/evaluations") ||
    targetUrl.includes("/legal-forms") ||
    targetUrl.includes("/judgments") ||
    targetUrl.includes("/precedents") ||
    targetUrl.includes("/testimonials")
  ) {
    return [];
  }
  return {};
};

const isLicensingRequest = (url: string): boolean => url.includes("/api/licensing/");

const createApiErrorResponse = (message: string, status = 503): Response =>
  new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export const fetchApi = async (url: string, options: RequestInit = {}) => {
  const viteEnvironment = (import.meta as ImportMeta & {
    env?: { MODE?: string; VITE_API_BASE_URL?: string };
  }).env;
  const apiBaseUrl = viteEnvironment?.VITE_API_BASE_URL?.trim()
    || (isTauriApp() && viteEnvironment?.MODE === "native-dev" ? window.location.origin : "");
  if ((isTauriApp() || isCapacitorApp()) && url.startsWith("/api/") && !apiBaseUrl) {
    return createApiErrorResponse(
      `Chưa cấu hình máy chủ API cho ứng dụng ${isCapacitorApp() ? "mobile" : "desktop"}. Quản trị viên cần thiết lập VITE_API_BASE_URL.`
    );
  }
  const requestUrl = resolveApiUrl(url, apiBaseUrl);

  let token: string | null = null;
  try {
    token = localStorage.getItem('token');
  } catch (e) {
    console.warn('Local storage disabled or failed:', e);
  }

  const headers = new Headers();
  
  // Safely import provided options.headers
  if (options.headers) {
    try {
      if (options.headers instanceof Headers) {
        options.headers.forEach((val, key) => {
          try { headers.set(key, val); } catch (e) {}
        });
      } else if (Array.isArray(options.headers)) {
        options.headers.forEach(([key, val]) => {
          try { headers.set(key, val); } catch (e) {}
        });
      } else if (typeof options.headers === 'object') {
        Object.entries(options.headers).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            try { headers.set(key, String(val)); } catch (e) {}
          }
        });
      }
    } catch (hErr) {
      console.warn('[API] Error copying headers:', hErr);
    }
  }

  // Sanitize token before setting Authorization header to prevent 'The string did not match the expected pattern'
  if (token && typeof token === 'string') {
    const cleanToken = token.trim();
    if (cleanToken && cleanToken !== 'undefined' && cleanToken !== 'null' && /^[\x20-\x7E]+$/.test(cleanToken)) {
      try {
        headers.set('Authorization', `Bearer ${cleanToken}`);
      } catch (authHeaderErr) {
        console.warn('[API] Failed to set Authorization header:', authHeaderErr);
      }
    }
  }

  if (isTauriApp()) {
    headers.set("X-App-Platform", "tauri");
    headers.set("X-App-Installation-Id", getInstallationId());
    const licenseToken = readLicenseToken();
    if (licenseToken) headers.set("X-App-License-Token", licenseToken);
  }

  // Prevent aggressive browser caching for all API calls
  try {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    headers.set('Pragma', 'no-cache');
    headers.set('Expires', '0');
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json, text/plain, */*');
    }
  } catch (e) {}

  // Prevent Service Worker / Browser bugs by appending a cache buster
  const separator = requestUrl.includes('?') ? '&' : '?';
  const cacheBustedUrl = `${requestUrl}${separator}_cb=${Date.now()}`;

  let response: Response;
  try {
    response = await fetch(cacheBustedUrl, {
      ...options,
      headers,
      credentials: options.credentials ?? 'include',
      cache: 'no-store',
    });
  } catch (err) {
    if (!options.signal?.aborted && !(err instanceof Error && err.name === "AbortError")) {
      console.warn(`[API] Native fetch failed for ${requestUrl}:`, err);
    }
    if (isLicensingRequest(url)) {
      return createApiErrorResponse(
        `Không thể kết nối máy chủ cấp phép tại ${requestUrl}. Kiểm tra URL API và trạng thái triển khai máy chủ.`
      );
    }
    const fallbackData = getSafeFallback(url);
    return {
      ok: false,
      status: 503,
      statusText: "Service Unavailable",
      headers: new Headers(),
      url: url,
      text: async () => "",
      json: async () => fallbackData,
    } as unknown as Response;
  }

  // Intercept and patch response body reading to be extremely robust against HTML / rate limits
  let bodyText = "";
  try {
    bodyText = await response.text();
  } catch (e) {
    console.warn("Failed to read response body:", e);
  }

  if (response.status === 402 && isTauriApp()) {
    try {
      const payload = JSON.parse(bodyText);
      if (payload?.code === "APP_LICENSE_REQUIRED") {
        window.dispatchEvent(new Event(TAURI_LICENSE_REQUIRED_EVENT));
      }
    } catch {
      // Other payment-required responses are not licensing events.
    }
  }

  if (response.status === 401) {
    if (!isPublicAuthenticationRequest(url, options.method)) clearStoredAuthentication();
  }

  Object.defineProperty(response, "text", {
    value: async () => bodyText,
    writable: true,
    configurable: true,
  });

  Object.defineProperty(response, "json", {
    value: async () => {
      if (response.status === 429) {
        console.warn(`[API] 429 Rate limit hit on ${url}. Returning safe fallback.`);
        return getSafeFallback(url);
      }
      const trimmed = bodyText.trim();
      if (
        trimmed.startsWith("<!DOCTYPE") ||
        trimmed.startsWith("<!doctype") ||
        trimmed.startsWith("<html") ||
        trimmed.includes("Starting Server...")
      ) {
        if (isLicensingRequest(url)) {
          const reason = response.status === 404
            ? "API cấp phép chưa được triển khai tại máy chủ này (HTTP 404)."
            : `Máy chủ cấp phép trả về trang không hợp lệ (HTTP ${response.status}).`;
          return { success: false, error: reason };
        }
        if (!isExpectedAuthProbe(url)) {
          console.warn(`[API] Intercepted HTML response from ${url}. Returning safe fallback.`);
        }
        return getSafeFallback(url);
      }
      try {
        return JSON.parse(bodyText);
      } catch (err) {
        if (isLicensingRequest(url)) {
          return {
            success: false,
            error: `Phản hồi API cấp phép không hợp lệ (HTTP ${response.status}). Kiểm tra API đã được triển khai.`,
          };
        }
        console.warn(`[API] JSON parse error for ${url}:`, err);
        return getSafeFallback(url);
      }
    },
    writable: true,
    configurable: true,
  });

  return response;
};

export const navigateTo = (path: string) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new Event('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
