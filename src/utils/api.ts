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

export const fetchApi = async (url: string, options: RequestInit = {}) => {
  const viteEnvironment = (import.meta as ImportMeta & {
    env?: { VITE_API_BASE_URL?: string };
  }).env;
  const requestUrl = resolveApiUrl(url, viteEnvironment?.VITE_API_BASE_URL);

  let token: string | null = null;
  try {
    token = localStorage.getItem('token');
  } catch (e) {
    console.warn('Local storage disabled or failed:', e);
  }

  const normalizedUrl = url.toLowerCase();
  const isAuthStatusEndpoint =
    normalizedUrl.includes('/api/auth/me') ||
    normalizedUrl.includes('/api/me') ||
    normalizedUrl.includes('/api/permissions/me') ||
    normalizedUrl.includes('/api/permissions');

  if (!token && isAuthStatusEndpoint) {
    const fallback = getSafeFallback(url);
    return new Response(JSON.stringify(fallback), {
      status: 401,
      statusText: 'Unauthorized',
      headers: { 'Content-Type': 'application/json' },
    });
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

  if (response.status === 401) {
    let errorMessage = "";
    try {
      const errorBody = JSON.parse(bodyText);
      errorMessage = String(errorBody?.error || errorBody?.message || "").trim();
    } catch {
      // Non-JSON 401 responses are not enough to prove the app session expired.
    }

    const isSessionFailure =
      isExpectedAuthProbe(url) ||
      [
        "Phiên đăng nhập đã hết hạn hoặc bị thu hồi",
        "Xác thực không hợp lệ hoặc chưa đăng nhập",
        "Yêu cầu đăng nhập",
        "login required",
      ].includes(errorMessage);
    if (isSessionFailure) clearStoredAuthentication();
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
        if (!isExpectedAuthProbe(url)) {
          console.warn(`[API] Intercepted HTML response from ${url}. Returning safe fallback.`);
        }
        return getSafeFallback(url);
      }
      try {
        return JSON.parse(bodyText);
      } catch (err) {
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
