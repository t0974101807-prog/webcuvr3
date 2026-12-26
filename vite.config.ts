import path from 'path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { ensureLocalTlsCertificates } from './scripts/local-tls';

const apiPort = process.env.API_PORT || '3000';

export default defineConfig(({ mode, command }) => {
    const isNativeDev = mode === 'native-dev';
    const appVersion = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')).version;
    const apiTarget = isNativeDev
      ? 'http://127.0.0.1:17863'
      : process.env.API_TARGET || `https://localhost:${apiPort}`;
    const localTls = command === 'serve' && !isNativeDev
      ? ensureLocalTlsCertificates()
      : undefined;
    if (localTls?.created) {
      console.info(`Trust the local HTTPS CA once: ${localTls.caCertificatePath}`);
    }
    const apiProxyTarget = {
      target: apiTarget,
      ...(localTls ? { ca: readFileSync(localTls.caCertificatePath) } : {}),
    };
    const nativeDevProxy = isNativeDev
      ? {
          ...apiProxyTarget,
          configure(proxy) {
            const rewriteNativeDevOrigin = (proxyReq, req) => {
              if (req.headers.origin === 'http://localhost:5173') {
                proxyReq.setHeader('origin', 'https://tauri.localhost');
              }
            };
            proxy.on('proxyReq', rewriteNativeDevOrigin);
            proxy.on('proxyReqWs', rewriteNativeDevOrigin);
            proxy.on('proxyRes', (proxyRes, req) => {
              if (req.headers.origin === 'http://localhost:5173') {
                proxyRes.headers['access-control-allow-origin'] = req.headers.origin;
              }
            });
          },
        }
      : apiProxyTarget;
    const apiProxy = process.env.LEGALOS_VITE_MIDDLEWARE === 'true'
      ? {}
      : {
          '/api': nativeDevProxy,
          '/public-ai': nativeDevProxy,
          '/uploads': nativeDevProxy,
          '/health': nativeDevProxy,
          '/socket.io': {
            ...nativeDevProxy,
            ws: true,
          },
        };
    const https = localTls
      ? {
          key: readFileSync(localTls.keyPath),
          cert: readFileSync(localTls.certificatePath),
        }
      : undefined;
    return {
      define: {
        __APP_VERSION__: JSON.stringify(appVersion),
      },
      server: {
        port: isNativeDev ? 5173 : 3000,
        host: isNativeDev ? 'localhost' : '0.0.0.0',
        https,
        proxy: apiProxy,
        watch: {
          usePolling: true,
          ignored: [
            '**/node_modules/**',
            '**/.git/**',
            '**/data/**',
            '**/dist/**',
            '**/*.db',
            '**/*.db-*',
            '**/*.sqlite',
            '**/*.sqlite-*',
            '**/*.sqlite3',
            '**/*.sqlite3-*',
            '**/android/app/src/main/assets/public/**',
          ],
        },
      },
      preview: { https, proxy: apiProxy },
      plugins: [
        react(),
        tailwindcss(),
        ...(['native', 'mobile'].includes(mode) ? [] : [
          VitePWA({
          registerType: 'autoUpdate',
          injectRegister: 'auto',
          devOptions: {
            enabled: false,
          },
          includeAssets: ['brand/anh-duong-mark-official.png'],
          manifest: {
            name: 'Ánh Dương Law ERP',
            short_name: 'Ánh Dương Law',
            description: 'Hệ thống quản trị và vận hành Công ty Luật Ánh Dương',
            start_url: '/erp',
            display: 'standalone',
            background_color: '#F8F6EF',
            theme_color: '#01434E',
            icons: [{ src: '/brand/anh-duong-mark-official.png', sizes: '768x768', type: 'image/png', purpose: 'any' }]
          },
          workbox: {
            cleanupOutdatedCaches: true,
            navigateFallbackDenylist: [/^\/api\//],
            maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          }
        })
        ])
      ],
      resolve: {
        alias: [
          { find: /^officeparser$/, replacement: 'officeparser/slim' },
          { find: '@', replacement: path.resolve(__dirname, '.') },
        ],
        dedupe: ['firebase', '@firebase/app', '@firebase/firestore', '@firebase/auth', '@firebase/component']
      },
      build: {
        chunkSizeWarningLimit: 2500,
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (!id.includes('node_modules')) return;
              if (id.includes('/node_modules/xlsx/') || id.includes('/node_modules/@e965/xlsx/')) return 'vendor-spreadsheet';
              if (id.includes('/node_modules/jspdf/')) return 'vendor-jspdf';
              if (id.includes('/node_modules/pdf-lib/')) return 'vendor-pdf-lib';
              if (id.includes('/node_modules/pako/')) return 'vendor-compression';
              if (id.includes('/node_modules/html2canvas/')) return 'vendor-canvas';
              if (id.includes('/node_modules/tailwind-merge/')) return 'vendor-tailwind-merge';
              if (id.includes('/node_modules/motion/') || id.includes('/node_modules/motion-dom/') || id.includes('/node_modules/motion-utils/') || id.includes('/node_modules/framer-motion/')) return 'vendor-motion';
              if (id.includes('/node_modules/recharts/')) return 'vendor-recharts';
              if (id.includes('/node_modules/d3-')) return 'vendor-d3';
              if (id.includes('/node_modules/firebase/')) return 'vendor-firebase-sdk';
              if (id.includes('/node_modules/@firebase/auth/')) return 'vendor-firebase-auth';
              if (id.includes('/node_modules/@firebase/firestore/')) return 'vendor-firebase-firestore';
              if (id.includes('/node_modules/@firebase/')) return 'vendor-firebase-core';
            }
          }
        }
      }
    };
});
