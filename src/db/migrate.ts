import 'dotenv/config';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'path';
import { fileURLToPath } from 'url';
import { closePool, createPool, db, isDatabaseConfigured, redactDatabaseSecrets } from './index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../drizzle');
const MIGRATION_ADVISORY_LOCK_ID = 73671828;

export async function runMigrations(): Promise<{
  status: 'migrated' | 'unconfigured' | 'error';
  tableCount?: number;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return { status: 'unconfigured' };
  }

  const pool = createPool();
  const client = await pool.connect().catch((err) => {
    const raw = err instanceof Error ? err.message : 'Database connection failed';
    const isInternalRenderDns = /ENOTFOUND/i.test(raw) && /dpg-[a-z0-9-]+-a\b/i.test(raw);
    if (isInternalRenderDns) {
      throw new Error('Internal Render database hostname is only reachable from Render services.');
    }
    throw new Error(redactDatabaseSecrets(raw));
  });

  let lockAcquired = false;
  try {
    // Prevent concurrent Render instances from racing during a rolling deploy
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_ADVISORY_LOCK_ID]);
    lockAcquired = true;

    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

    const check = await client.query<{
      table_count: number;
      has_users: boolean;
      has_users_uid_unique: boolean;
    }>(
      `SELECT
         count(*)::int AS table_count,
         EXISTS (
           SELECT 1 FROM information_schema.tables
           WHERE table_schema = 'public' AND table_name = 'users'
         ) AS has_users,
         EXISTS (
           SELECT 1 FROM pg_constraint c
           JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
           WHERE c.conrelid = 'public.users'::regclass
             AND c.contype IN ('u', 'p')
             AND a.attname = 'uid'
         ) AS has_users_uid_unique
       FROM information_schema.tables
       WHERE table_schema = 'public'`,
    );

    const row = check.rows[0];
    if (!row?.has_users) {
      throw new Error('Post-migration verification failed: table "users" is still missing.');
    }
    if (!row?.has_users_uid_unique) {
      throw new Error('Post-migration verification failed: unique constraint on "users"."uid" is missing.');
    }

    return { status: 'migrated', tableCount: row.table_count };
  } catch (err) {
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ??
      (err as { cause?: { code?: string } })?.cause?.code;

    // Restricted runtime DB roles (e.g., managed Cloud SQL app users) cannot create schemas/tables.
    // If all required tables already exist with the users.uid unique constraint, proceed safely.
    if (pgCode === '42501') {
      try {
        const verify = await client.query<{
          table_count: number;
          has_users: boolean;
          has_uid_unique: boolean;
        }>(
          `SELECT
             count(*)::int AS table_count,
             EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') AS has_users,
             EXISTS (
               SELECT 1 FROM pg_constraint c
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
               WHERE c.conrelid = 'public.users'::regclass
                 AND c.contype IN ('u', 'p')
                 AND a.attname = 'uid'
             ) AS has_uid_unique
           FROM information_schema.tables
           WHERE table_schema = 'public'`,
        );
        const v = verify.rows[0];
        if (v?.has_users && v?.has_uid_unique && v.table_count >= 32) {
          return { status: 'migrated', tableCount: v.table_count };
        }
      } catch {
        // Fall through to returning the original error
      }
    }

    const raw = err instanceof Error ? err.message : 'Migration failed';
    return { status: 'error', error: redactDatabaseSecrets(raw) };
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_ADVISORY_LOCK_ID]).catch(() => {});
    }
    client.release();
  }
}

// Allow running directly via CLI: npm run db:migrate
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runMigrations()
    .then(async (result) => {
      if (result.status === 'migrated') {
        console.log(`PostgreSQL migrations complete (${result.tableCount} public tables present).`);
      } else if (result.status === 'unconfigured') {
        console.error('Database is not configured. Set DATABASE_URL before running migrations.');
        process.exitCode = 1;
      } else {
        console.error('PostgreSQL migration failed:', result.error);
        process.exitCode = 1;
      }
      await closePool();
    })
    .catch(async (err) => {
      const msg = err instanceof Error ? err.message : 'Migration error';
      console.error('PostgreSQL migration failed:', redactDatabaseSecrets(msg));
      await closePool().catch(() => {});
      process.exit(1);
    });
}
