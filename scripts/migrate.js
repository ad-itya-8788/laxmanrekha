import { readdir, readFile } from 'node:fs/promises';

if (process.env.DATABASE_URL_UNPOOLED) process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
const { db, transaction } = await import('../src/server/db.js');

try {
  const directory = new URL('../db/migrations/', import.meta.url);
  const files = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort();
  await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(710427)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    for (const file of files) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
      if (applied.rowCount) continue;
      await client.query(await readFile(new URL(file, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations VALUES ($1)', [file]);
      console.log('Applied', file);
    }
  });
} finally {
  await db.end();
}
