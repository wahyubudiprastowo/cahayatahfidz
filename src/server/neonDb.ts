import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

function isValidPostgresUrl(url?: string): boolean {
  if (!url || url.includes('...')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:';
  } catch {
    return false;
  }
}

const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
const databaseUrl = isValidPostgresUrl(rawDatabaseUrl) ? rawDatabaseUrl : null;

export const neonConfigured = Boolean(databaseUrl);

let sqlInstance: NeonQueryFunction<false, false> | null = null;
if (databaseUrl) {
  try {
    sqlInstance = neon(databaseUrl);
  } catch (err) {
    console.warn('[Neon DB] Failed to initialize neon client:', err);
  }
}

export const sql = sqlInstance;

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  if (!sql) {
    console.warn('[Neon DB] Query called but database is not configured');
    return [];
  }

  try {
    return (await sql.query(text, params)) as T[];
  } catch (err) {
    console.warn('[Neon DB] Query execution error:', err);
    return [];
  }
}

export async function assertDatabaseConnection(): Promise<void> {
  if (!sql) {
    throw new Error('DATABASE_URL belum dikonfigurasi di server');
  }
  await sql.query('select 1 as ok');
}
