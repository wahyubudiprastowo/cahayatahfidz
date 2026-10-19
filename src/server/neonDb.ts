import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL?.trim();

export const neonConfigured = Boolean(databaseUrl);
export const sql: NeonQueryFunction<false, false> | null = databaseUrl ? neon(databaseUrl) : null;

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  if (!sql) {
    throw new Error('DATABASE_URL belum dikonfigurasi di server');
  }

  return (await sql.query(text, params)) as T[];
}

export async function assertDatabaseConnection(): Promise<void> {
  await query('select 1 as ok');
}
