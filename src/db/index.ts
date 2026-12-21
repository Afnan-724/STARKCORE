
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function redactDatabaseSecrets(message: string): string {
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, 'postgresql://[REDACTED]')
    .replace(/(password\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
}

function parseSslSetting(
  urlStr: string
): boolean | { rejectUnauthorized: boolean } {
  try {
    const parsed = new URL(urlStr);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();

    if (sslMode === 'disable') return false;

    const hostname = parsed.hostname;

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1'
    ) {
      return false;
    }

    return { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

export function isDatabaseConfigured(): boolean {
  const databaseUrl = process.env['DATABASE_URL']?.trim();

  if (databaseUrl && /^postgres(ql)?:\/\//i.test(databaseUrl)) {
    return true;
  }

  return Boolean(
    process.env['SQL_HOST']?.trim() &&
      process.env['SQL_USER']?.trim() &&
      process.env['SQL_DB_NAME']?.trim(),
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env['DATABASE_URL']?.trim();

    if (databaseUrl) {
      if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) {
        console.error(
          'DATABASE_URL is configured with an unsupported protocol.'
        );
      }

      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: parseSslSetting(databaseUrl),
        max: 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error(
        'Unexpected error on idle SQL pool client:',
        redactDatabaseSecrets(err.message)
      );
    });
  }

  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export async function checkDatabaseConnection(): Promise<{
  status: 'connected' | 'error' | 'unconfigured';
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return { status: 'unconfigured' };
  }

  try {
    await pool.query('SELECT 1');
    return { status: 'connected' };
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : 'Database connection failed';

    const isInternalRenderDns =
      /ENOTFOUND/i.test(raw) && /dpg-[a-z0-9-]+-a\b/i.test(raw);

    if (isInternalRenderDns) {
      return {
        status: 'error',
        error:
          'Internal Render database hostname is only reachable from Render services (not external hosts).',
      };
    }

    return {
      status: 'error',
      error: redactDatabaseSecrets(raw),
    };
  }
}

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}
