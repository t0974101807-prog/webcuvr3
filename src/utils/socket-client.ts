import { io as originalIo } from 'socket.io-client';
export * from 'socket.io-client';
import { isCapacitorApp, isTauriApp, getInstallationId, readLicenseToken, TAURI_LICENSE_REQUIRED_EVENT } from './tauriRuntime';

export const io = (url?: any, options?: any) => {
  const viteEnv = (import.meta as ImportMeta & { env?: { MODE?: string; VITE_API_BASE_URL?: string } }).env;
  const isTauri = isTauriApp();
  const isNativeClient = typeof window !== 'undefined' && (
    isCapacitorApp() || isTauri || Boolean(viteEnv?.VITE_API_BASE_URL)
  );
  const apiBaseUrl = (
    viteEnv?.VITE_API_BASE_URL?.trim()
    || (isTauri && viteEnv?.MODE === 'native-dev' ? window.location.origin : '')
  ).replace(/\/$/, '');
  
  if (isNativeClient && !apiBaseUrl) {
    if (url && typeof url === 'object') options = url;
    url = undefined;
    options = { ...options, autoConnect: false };
  } else if (isNativeClient && apiBaseUrl) {
    if (!url || typeof url !== 'string') {
      if (url && typeof url === 'object') {
        options = url;
      }
      url = apiBaseUrl;
    } else if (url.startsWith('/')) {
      url = `${apiBaseUrl}${url}`;
    }
  }
  
  const socketOptions = isTauri
    ? {
        ...options,
        auth: {
          ...options?.auth,
          appPlatform: 'tauri',
          installationId: getInstallationId(),
          licenseToken: readLicenseToken(),
        },
      }
    : options;

  const socket = originalIo(url, socketOptions);
  if (isTauri) {
    socket.on('connect_error', (error) => {
      if (error.message === 'APP_LICENSE_REQUIRED') {
        window.dispatchEvent(new Event(TAURI_LICENSE_REQUIRED_EVENT));
      }
    });
  }
  return socket;
};
