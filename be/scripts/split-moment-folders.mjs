// Moves moment files in the image-video bucket from moments/<file> into
// moments/photos/<file> or moments/videos/<file>, and updates the database to match.
// Safe to run again: files already in a subfolder are left alone.
//
//   node scripts/split-moment-folders.mjs [--dry]
import pg from 'pg';

process.loadEnvFile('.env');
const dry = process.argv.includes('--dry');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing from .env');
const db = process.env.DATA_POSTGRESQL.trim();
const u = new URL(db);
const ref = u.username.split('.')[1] ?? u.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
const base = `${(process.env.SUPABASE_URL?.trim() || `https://${ref}.supabase.co`).replace(/\/$/, '')}/storage/v1`;
const headers = key.startsWith('eyJ') ? { apikey: key, authorization: `Bearer ${key}` } : { apikey: key };
const BUCKET = 'image-video';
const PREFIX = `/media/${BUCKET}/`;

const client = new pg.Client({ connectionString: db, ssl: { rejectUnauthorized: false } });
await client.connect();
const { rows } = await client.query(
  `select id, image_url from moments
   where image_url like $1 and image_url not like $2 and image_url not like $3`,
  [`${PREFIX}moments/%`, `${PREFIX}moments/photos/%`, `${PREFIX}moments/videos/%`],
);
console.log(`${rows.length} moments to sort`);
let moved = 0;
let failed = 0;
for (const row of rows) {
  const from = row.image_url.slice(PREFIX.length);
  const file = from.slice('moments/'.length);
  const kind = /\.(mov|mp4)$/i.test(file) ? 'videos' : 'photos';
  const to = `moments/${kind}/${file}`;
  try {
    if (!dry) {
      const res = await fetch(`${base}/object/move`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ bucketId: BUCKET, sourceKey: from, destinationKey: to }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 150)}`);
      await client.query('update moments set image_url = $1 where id = $2', [PREFIX + to, row.id]);
    }
    moved++;
    console.log(`  ✓ ${from} → ${to}${dry ? ' (dry run)' : ''}`);
  } catch (error) {
    failed++;
    console.log(`  ✗ ${from}: ${error.message}`);
  }
}
await client.end();
console.log(`\n${dry ? 'Would move' : 'Moved'} ${moved}, failed ${failed}.`);
