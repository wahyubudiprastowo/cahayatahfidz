import 'dotenv/config';
import { readFile, readdir } from 'node:fs/promises';

// Migrations must use Neon's direct/unpooled connection. The application uses
// DATABASE_URL (pooled) for normal request traffic.
if (process.env.DATABASE_URL_UNPOOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

const { query } = await import('../src/server/neonDb.js');

const files = (await readdir(new URL('../db/', import.meta.url)))
  .filter((file) => /^\d+_.*\.sql$/.test(file))
  .sort();
const requestedMigration = process.argv[2];
if (requestedMigration && !files.includes(requestedMigration)) {
  throw new Error('Nama migrasi tidak ditemukan di direktori db.');
}

for (const file of requestedMigration ? [requestedMigration] : files) {
  const migration = await readFile(new URL(`../db/${file}`, import.meta.url), 'utf8');
  const statements = migration
    .replace(/^\s*--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement && !statement.startsWith('--'));

  for (const [index, statement] of statements.entries()) {
    try {
      await query(statement);
      console.log(`${file}: statement ${index + 1}/${statements.length} applied`);
    } catch (error: any) {
      // Duplicate enum types are safe when the initial schema was already run.
      if (error?.code === '42710' && /^create type\s+[a-z0-9_]+\s+as enum/i.test(statement)) {
        console.log(`${file}: statement ${index + 1}/${statements.length} skipped (enum already exists)`);
        continue;
      }
      throw error;
    }
  }
}

console.log(`Neon migrations applied successfully (${(requestedMigration ? [requestedMigration] : files).join(', ')})`);
