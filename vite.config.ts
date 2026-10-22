import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';


export default defineConfig(({ mode }) => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
      },
      plugins: [
        react(),
        tailwindcss()
      ],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        },
        dedupe: ['firebase', '@firebase/app', '@firebase/firestore', '@firebase/auth', '@firebase/component']
      },
      build: {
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
