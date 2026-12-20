import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function sanitizeFrontendApiBaseUrl(rawValue: string | undefined): {
  safeBaseUrl: string;
  errorFlag: '' | 'postgres' | 'invalid';
} {
  const raw = (rawValue ?? '').trim();
  if (!raw) return { safeBaseUrl: '', errorFlag: '' };
  if (/^postgres(ql)?:\/\//i.test(raw)) {
    console.warn(
      '[STARKCORE build guard] Blocked a PostgreSQL connection string from being bundled into VITE_API_BASE_URL. Remove it from frontend secrets immediately.',
    );
    return { safeBaseUrl: '', errorFlag: 'postgres' };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      console.warn('[STARKCORE build guard] Blocked non-HTTP(S) VITE_API_BASE_URL value.');
      return { safeBaseUrl: '', errorFlag: 'invalid' };
    }
    return {
      safeBaseUrl: parsed.origin + parsed.pathname.replace(/\/+$/, ''),
      errorFlag: '',
    };
  } catch {
    console.warn('[STARKCORE build guard] Blocked invalid VITE_API_BASE_URL value.');
    return { safeBaseUrl: '', errorFlag: 'invalid' };
  }
}

export default defineConfig(({ command, mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const rawApiBase = process.env.VITE_API_BASE_URL ?? fileEnv.VITE_API_BASE_URL ?? '';
  const { safeBaseUrl, errorFlag } = sanitizeFrontendApiBaseUrl(rawApiBase);

  return {
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(safeBaseUrl),
      __STARKCORE_API_URL_ERROR__: JSON.stringify(errorFlag),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'offline.html'],
        manifest: {
          id: '/',
          name: 'STARKCORE Command Centre',
          short_name: 'STARKCORE',
          description: 'Your Life. Your Mission. Your Command. Avengers-inspired personal intelligence and productivity system.',
          theme_color: '#07090d',
          background_color: '#07090d',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,jpg}'],
          navigateFallback: command === 'build' ? '/index.html' : null,
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\/aistudio\//, /\.mp4$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'disable-vite-client-ws-when-hmr-off',
        apply: 'serve',
        transform(code, id) {
          const normalizedId = id.replace(/\\/g, '/').split('?')[0];
          if (normalizedId.endsWith('/vite/dist/client/client.mjs')) {
            return code.replace(
              /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
              'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });'
            );
          }
          return null;
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'framer-motion'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: false,
      ws: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
