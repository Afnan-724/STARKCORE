import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkDatabaseConnection } from './src/db/index.ts';
import { runMigrations } from './src/db/migrate.ts';
import { apiRouter } from './src/routes/api.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const rawList = [
    process.env['CORS_ALLOWED_ORIGINS'] ?? '',
    process.env['APP_URL'] ?? '',
  ];
  for (const entry of rawList) {
    for (const part of entry.split(',')) {
      const cleaned = normalizeOrigin(part);
      if (cleaned && cleaned !== 'MY_APP_URL') {
        try {
          allowed.add(new URL(cleaned).origin);
        } catch {
          // Ignore malformed origin entries
        }
      }
    }
  }
  return allowed;
}

const allowedOrigins = buildAllowedOrigins();

async function startServer() {
  // Run idempotent Drizzle SQL migrations BEFORE accepting requests.
  try {
    const migrationResult = await runMigrations();
    if (migrationResult.status === 'migrated') {
      console.log(`PostgreSQL migrations verified (${migrationResult.tableCount} public tables present).`);
    } else if (migrationResult.status === 'unconfigured') {
      console.warn('PostgreSQL not configured; set DATABASE_URL on the backend.');
    } else {
      console.error('PostgreSQL migration failed:', migrationResult.error);
      if (isProduction) {
        process.exit(1);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Migration failed';
    console.error('PostgreSQL startup migration error:', msg);
    if (isProduction) {
      process.exit(1);
    }
  }

  const app = express();
  app.set('trust proxy', 1);

  // Strict origin-allowlist CORS for cross-origin Netlify -> Render API requests (never wildcard)
  app.use('/api', (req, res, next) => {
    const requestOrigin = req.headers.origin ? normalizeOrigin(req.headers.origin) : '';
    if (requestOrigin) {
      res.setHeader('Vary', 'Origin');
      if (allowedOrigins.has(requestOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
        res.setHeader('Access-Control-Max-Age', '86400');
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
        return;
      }
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({ status: 'ok', service: 'STARKCORE API' });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STARKCORE command server listening on http://0.0.0.0:${PORT}`);
    if (isProduction) {
      console.log(
        allowedOrigins.size > 0
          ? `CORS allowlist active (${allowedOrigins.size} origin(s)).`
          : 'CORS allowlist is empty; set CORS_ALLOWED_ORIGINS for cross-origin Netlify access.',
      );
    }
    void checkDatabaseConnection().then((dbStatus) => {
      if (dbStatus.status === 'connected') {
        console.log('PostgreSQL connection verified.');
      } else if (dbStatus.status === 'unconfigured') {
        console.warn('PostgreSQL not configured; set DATABASE_URL on the backend.');
      } else {
        console.error('PostgreSQL connection check failed:', dbStatus.error);
      }
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start STARKCORE server:', err);
  process.exit(1);
});
