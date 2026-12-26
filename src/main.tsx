import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { LanguageProvider } from './hooks/useLanguage'
import { AppProvider } from './context/AppContext'
import { resolveApiUrl } from './utils/api'
import GlobalAIAssistant from './components/GlobalAIAssistant'
import { ErrorBoundary } from './components/ErrorBoundary'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import TauriLicenseGate from './components/TauriLicenseGate'
import CookieConsentBanner from './components/CookieConsentBanner'
import { isCapacitorApp, isTauriApp, readLicenseToken } from './utils/tauriRuntime'
import './index.css'

// --- NATIVE CLIENT API AND UPLOAD REDIRECTION INTERCEPTOR ---
if (typeof window !== 'undefined') {
  const viteEnv = (import.meta as ImportMeta & { env?: { MODE?: string; VITE_API_BASE_URL?: string } }).env;
  const isCapacitor = isCapacitorApp();
  const isNativeClient = isCapacitor || isTauriApp() || Boolean(viteEnv?.VITE_API_BASE_URL);
  if (isNativeClient) {
    const developmentApiUrl = viteEnv?.MODE === 'native-dev' ? window.location.origin : '';
    const API_BASE_URL = (viteEnv?.VITE_API_BASE_URL || developmentApiUrl || '').replace(/\/$/, '');
    const originalFetch = window.fetch;

    // Helper to recursively rewrite absolute upload paths inside JSON responses
    const rewriteUploads = (obj: any, baseUrl: string): any => {
      if (!obj) return obj;
      if (typeof obj === 'string') {
        if (obj.startsWith('/uploads/')) {
          return `${baseUrl}${obj}`;
        }
        if (obj.startsWith('/api/secure-files/')) {
          return resolveApiUrl(obj, baseUrl);
        }
        return obj;
      }
      if (Array.isArray(obj)) {
        return obj.map(item => rewriteUploads(item, baseUrl));
      }
      if (typeof obj === 'object') {
        const newObj: any = {};
        for (const key in obj) {
          if (Object.prototype.hasOwnProperty.call(obj, key)) {
            newObj[key] = rewriteUploads(obj[key], baseUrl);
          }
        }
        return newObj;
      }
      return obj;
    };

    window.fetch = async function (input, init) {
      let finalInput = input;
      if (typeof input === 'string') {
        if (API_BASE_URL && (input.startsWith('/api') || input.startsWith('/public-ai') || input.startsWith('/uploads'))) {
          finalInput = `${API_BASE_URL}${input}`;
        }
      } else if (input instanceof URL) {
        if (API_BASE_URL && (input.pathname.startsWith('/api') || input.pathname.startsWith('/public-ai') || input.pathname.startsWith('/uploads'))) {
          finalInput = `${API_BASE_URL}${input.pathname}${input.search}`;
        }
      } else if (input && typeof input === 'object' && 'url' in (input as any)) {
        const req = input as any;
        if (API_BASE_URL && (req.url.startsWith('/api') || req.url.startsWith('/public-ai') || req.url.startsWith('/uploads'))) {
          finalInput = new Request(`${API_BASE_URL}${req.url}`, req);
        }
      }

      let finalInit = init;
      if (isTauriApp()) {
        const requestUrl = finalInput instanceof Request ? finalInput.url : String(finalInput);
        const requestPath = new URL(requestUrl, window.location.href).pathname;
        if (requestPath.startsWith('/api/')) {
          const headers = new Headers(finalInput instanceof Request ? finalInput.headers : undefined);
          new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
          headers.set('X-App-Platform', 'tauri');
          const licenseToken = readLicenseToken();
          if (licenseToken) headers.set('X-App-License-Token', licenseToken);
          finalInit = { ...init, headers };
        }
      }

      const response = await originalFetch(finalInput, finalInit);

      // Intercept .json() and .text() to automatically map relative upload links to absolute production server URLs
      const originalJson = response.json;
      const originalText = response.text;

      response.json = async function () {
        const data = await originalJson.call(response);
        return rewriteUploads(data, API_BASE_URL);
      };

      response.text = async function () {
        const text = await originalText.call(response);
        return text.replace(/"\/uploads\//g, `"${API_BASE_URL}/uploads/`);
      };

      return response;
    };
  }
}
// --- END NATIVE CLIENT INTERCEPTOR ---

// --- FIRESTORE IDLE CONNECTION STREAM ERROR MITIGATION ---
if (typeof window !== 'undefined') {
  const originalConsoleError = console.error;
  const normalizeLogArg = (arg: unknown) => {
    if (!arg) return '';
    if (typeof arg === 'string') return arg;
    if (arg instanceof Error) return `${arg.message}\n${arg.stack || ''}`;
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  };

  const isIgnorableRuntimeWarning = (...args: any[]) => {
    const text = args.map(normalizeLogArg).join(' ').toLowerCase();
    const isFirestoreIdleStream =
      (text.includes('@firebase/firestore') || text.includes('firestore')) &&
      (text.includes('disconnecting idle stream') || text.includes('timed out waiting for new targets') || text.includes("listen' stream"));

    const isQuotaWarning =
      text.includes('quota exceeded') ||
      text.includes('resource exhausted') ||
      text.includes('429') ||
      text.includes('rate limit') ||
      text.includes('limit exceeded');

    return isFirestoreIdleStream || isQuotaWarning;
  };

  console.error = function (...args: any[]) {
    if (isIgnorableRuntimeWarning(...args)) {
      console.warn('[Runtime warning downgraded to non-fatal]:', ...args);
      return;
    }

    originalConsoleError.apply(console, args);
  };

  const isLocalhost = ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname) || window.location.hostname.endsWith('.local');
  if (isLocalhost && 'serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      } catch {
        // Ignore local cache cleanup errors; they should never block app startup.
      }
    });
  }
}
// --- END FIRESTORE IDLE CONNECTION STREAM ERROR MITIGATION ---

// --- COMPREHENSIVE ERROR LOGGING SYSTEM ---
const remoteLogUrl = '/api/logs';

const sendLogToRemote = async (logData: any) => {
  try {
    await fetch(remoteLogUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(logData),
    });
  } catch (err) {
    // Fail silently so it doesn't disrupt the frontend experience
  }
};

const handleGlobalError = (message: string, source?: string, lineno?: number, colno?: number, error?: Error) => {
  const logPayload = {
    type: 'unhandled_error',
    message,
    source,
    line: lineno,
    column: colno,
    stack: error?.stack || null,
    timestamp: new Date().toISOString(),
    userAgent: navigator.userAgent,
    url: window.location.href,
  };
  
  console.error('[App Init Error Log]:', logPayload);
  sendLogToRemote(logPayload);
};

if (typeof window !== 'undefined') {
  window.onerror = (message, source, lineno, colno, error) => {
    handleGlobalError(String(message), source, lineno, colno, error);
    return false; // Let browser handle it as well
  };

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const logPayload = {
      type: 'unhandled_rejection',
      message: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : null,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
    };

    console.error('[App Init Rejection Log]:', logPayload);
    sendLogToRemote(logPayload);
  });

  (window as any).__logAppError = (error: Error, errorInfo?: React.ErrorInfo) => {
    const logPayload = {
      type: 'react_lifecycle_error',
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo?.componentStack || null,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
    };

    console.error('[App React Lifecycle Error Log]:', logPayload);
    sendLogToRemote(logPayload);
  };
}
// --- END COMPREHENSIVE ERROR LOGGING SYSTEM ---

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <TauriLicenseGate>
        <LanguageProvider>
          <AppProvider>
            <App />
            <CookieConsentBanner />
            <AppUpdatePrompt />
          </AppProvider>
        </LanguageProvider>
      </TauriLicenseGate>
    </ErrorBoundary>
  </React.StrictMode>,
)
