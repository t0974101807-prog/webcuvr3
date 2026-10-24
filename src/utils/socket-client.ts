import { io as originalIo } from 'socket.io-client';
export * from 'socket.io-client';

const API_BASE_URL = 'https://ais-pre-kp42ylutq362o2onqg6bi4-202290959271.asia-southeast1.run.app';

export const io = (url?: any, options?: any) => {
  const viteEnv = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env;
  const isNativeClient = typeof window !== 'undefined' && (
    Boolean((window as any).Capacitor) || Boolean(viteEnv?.VITE_API_BASE_URL)
  );
  const apiBaseUrl = (viteEnv?.VITE_API_BASE_URL || API_BASE_URL).replace(/\/$/, '');
  
  if (isNativeClient) {
    if (!url || typeof url !== 'string') {
      if (url && typeof url === 'object') {
        options = url;
      }
      url = apiBaseUrl;
    } else if (url.startsWith('/')) {
      url = `${apiBaseUrl}${url}`;
    }
  }
  
  return originalIo(url, options);
};
