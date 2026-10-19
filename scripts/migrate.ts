import 'dotenv/config';
import { readFile } from 'node:fs/promises';

// Migrations must use Neon's direct/unpooled connection. The application uses
// DATABASE_URL (pooled) for normal request traffic.
if (process.env.DATABASE_URL_UNPOOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

const { query } = await import('../src/server/neonDb.js');

const migrationPath = new URL('../db/001_initial_schema.sql', import.meta.url);
const migration = await readFile(migrationPath, 'utf8');

// This initial migration intentionally contains no function bodies or semicolons
// inside strings, so splitting statements is safe for the first bootstrap.
const statements = migration
  .replace(/^\s*--.*$/gm, '')
  .split(';')
  .map((statement) => statement.trim())
  .filter((statement) => statement && !statement.startsWith('--'));

for (const [index, statement] of statements.entries()) {
  try {
    await query(statement);
    console.log(`migration statement ${index + 1}/${statements.length} applied`);
  } catch (error: any) {
    // The initial schema predates a migration table and may have been partially
    // applied manually. PostgreSQL error 42710 is only tolerated for duplicate
    // enum types; all other errors must stop the migration.
    if (error?.code === '42710' && /^create type\s+[a-z0-9_]+\s+as enum/i.test(statement)) {
      console.log(`migration statement ${index + 1}/${statements.length} skipped (enum already exists)`);
      continue;
    }
    throw error;
  }
}

console.log('Neon initial schema applied successfully');
