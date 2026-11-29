// Moves photos, videos and avatars saved on this server's disk (/uploads/…) into the
// Supabase Storage buckets, and points the database at them (/media/<bucket>/…).
// The files on disk are left where they are, as a backup. Safe to run again: rows
// already moved are skipped.
//
//   npm run media:migrate            (does it)
//   npm run media:migrate -- --dry   (only says what it would do)
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

process.loadEnvFile('.env');
const dry = process.argv.includes('--dry');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const db = process.env.DATA_POSTGRESQL?.trim();
if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing from .env');

const u = new URL(db);
const ref = u.username.split('.')[1] ?? u.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
const base = `${(process.env.SUPABASE_URL?.trim() || `https://${ref}.supabase.co`).replace(/\/$/, '')}/storage/v1`;
const headers = key.startsWith('eyJ') ? { apikey: key, authorization: `Bearer ${key}` } : { apikey: key };
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime' };

async function upload(bucket, path, bytes) {
  const ext = path.split('.').pop();
  const res = await fetch(`${base}/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': TYPES[ext] ?? 'application/octet-stream', 'x-upsert': 'true' },
    body: new Uint8Array(bytes),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
}

const client = new pg.Client({ connectionString: db, ssl: { rejectUnauthorized: false } });
await client.connect();
const jobs = [
  { table: 'moments', column: 'image_url', bucket: 'image-video' },
  { table: 'users', column: 'avatar_url', bucket: 'avatar' },
];
let moved = 0;
let failed = 0;
for (const { table, column, bucket } of jobs) {
  const { rows } = await client.query(
    `select id, ${column} as url from ${table} where ${column} like '/uploads/%'`,
  );
  console.log(`${table}: ${rows.length} to move`);
  for (const row of rows) {
    const path = row.url.slice('/uploads/'.length);
    try {
      const bytes = await readFile(join('uploads', path));
      if (!dry) {
        await upload(bucket, path, bytes);
        await client.query(`update ${table} set ${column} = $1 where id = $2`, [
          `/media/${bucket}/${path}`,
          row.id,
        ]);
      }
      moved++;
      console.log(`  ✓ ${row.url} → /media/${bucket}/${path}${dry ? ' (dry run)' : ''}`);
    } catch (error) {
      failed++;
      console.log(`  ✗ ${row.url}: ${error.message}`);
    }
  }
}
await client.end();
console.log(`\n${dry ? 'Would move' : 'Moved'} ${moved}, failed ${failed}.`);
