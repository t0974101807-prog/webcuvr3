import type { CapacitorConfig } from '@capacitor/cli';

const capServerUrl = process.env.CAP_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'com.anhduonglaw.app',
  appName: 'Ánh Dương Law',
  webDir: 'dist',
  server: {
    iosScheme: 'capacitor',
    androidScheme: 'https',
    ...(capServerUrl
      ? {
          url: capServerUrl,
          cleartext: capServerUrl.startsWith('http://')
        }
      : {})
  }
};

export default config;
