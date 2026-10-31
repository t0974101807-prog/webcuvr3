import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';


export default defineConfig(({ mode }) => {
    const isNativeDev = mode === 'native-dev';
    return {
      server: {
        port: isNativeDev ? 5173 : 3000,
        host: isNativeDev ? 'localhost' : '0.0.0.0',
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
      preview: {
        proxy: {
          '/api': 'http://localhost:3000',
          '/public-ai': 'http://localhost:3000',
          '/uploads': 'http://localhost:3000',
          '/health': 'http://localhost:3000',
          '/socket.io': {
            target: 'http://localhost:3000',
            ws: true,
          },
        },
      },
      plugins: [
        react(),
        tailwindcss(),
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
