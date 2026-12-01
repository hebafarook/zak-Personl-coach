import fs from 'fs';
import path from 'path';
import { pool } from './db';

export async function migrate() {
  const dir = path.join(__dirname, '..', 'migrations');
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const done = await pool.query('SELECT 1 FROM schema_migrations WHERE name=$1', [f]);
    if (done.rowCount) continue;
    await pool.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    await pool.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
    console.log(`applied ${f}`);
  }
}

if (require.main === module) migrate().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
