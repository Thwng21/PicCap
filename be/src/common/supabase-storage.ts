import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** The buckets made in the Supabase dashboard, both private. */
export const BUCKETS = { avatars: 'avatar', media: 'image-video' } as const;
export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];
export const isBucket = (b: string): b is Bucket =>
  (Object.values(BUCKETS) as string[]).includes(b);

/** How long a signed link to a private file works, and how long we reuse one. */
const SIGNED_TTL_S = 60 * 60;
const REUSE_MS = 50 * 60 * 1000;

/**
 * Files in Supabase Storage, through its REST API with the service key (server only:
 * it bypasses the buckets' policies). The buckets are private, so files are read
 * through short-lived signed links.
 *
 * SUPABASE_URL defaults to the project of DATA_POSTGRESQL; the key is
 * SUPABASE_SERVICE_ROLE_KEY (the legacy service_role JWT, or a new sb_secret_ key).
 */
@Injectable()
export class SupabaseStorage {
  private readonly logger = new Logger(SupabaseStorage.name);
  private readonly base: string | null;
  private readonly headers: Record<string, string>;
  private readonly signed = new Map<string, { url: string; at: number }>();

  constructor(config: ConfigService) {
    const key = config.get<string>('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    const url =
      config.get<string>('SUPABASE_URL')?.trim() ??
      projectUrlFrom(config.get<string>('DATA_POSTGRESQL'));
    this.base = key && url ? `${url.replace(/\/$/, '')}/storage/v1` : null;
    // A legacy key is a JWT and goes in both headers; a new sb_secret_ key only as the
    // apikey (the gateway turns it into a token itself).
    this.headers = key
      ? key.startsWith('eyJ')
        ? { apikey: key, authorization: `Bearer ${key}` }
        : { apikey: key }
      : {};
    // Photos and videos are only ever kept in Supabase Storage: no key, no start.
    if (!this.base)
      throw new Error(
        'SUPABASE_SERVICE_ROLE_KEY is missing from .env: PicCap stores every photo and video in Supabase Storage and cannot start without it.',
      );
  }

  get enabled() {
    return this.base !== null;
  }

  async upload(
    bucket: Bucket,
    path: string,
    body: Buffer,
    contentType: string,
  ) {
    const res = await fetch(
      `${this.base}/object/${bucket}/${encodePath(path)}`,
      {
        method: 'POST',
        headers: {
          ...this.headers,
          'content-type': contentType,
          'cache-control': '31536000',
        },
        body: new Uint8Array(body),
      },
    );
    if (!res.ok) throw new Error(`upload to ${bucket}: ${await describe(res)}`);
  }

  /** A link that opens the private file for an hour (reused while it's still fresh). */
  async signedUrl(bucket: Bucket, path: string) {
    const key = `${bucket}/${path}`;
    const hit = this.signed.get(key);
    if (hit && Date.now() - hit.at < REUSE_MS) return hit.url;
    const res = await fetch(
      `${this.base}/object/sign/${bucket}/${encodePath(path)}`,
      {
        method: 'POST',
        headers: { ...this.headers, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: SIGNED_TTL_S }),
      },
    );
    if (!res.ok) throw new Error(`sign ${key}: ${await describe(res)}`);
    const { signedURL } = (await res.json()) as { signedURL: string };
    const url = `${this.base}${signedURL.startsWith('/') ? '' : '/'}${signedURL}`;
    if (this.signed.size > 5_000) this.signed.clear();
    this.signed.set(key, { url, at: Date.now() });
    return url;
  }

  /** Best effort: a file left behind only costs space. */
  async remove(bucket: Bucket, paths: string[]) {
    if (!this.base || paths.length === 0) return;
    try {
      const res = await fetch(`${this.base}/object/${bucket}`, {
        method: 'DELETE',
        headers: { ...this.headers, 'content-type': 'application/json' },
        body: JSON.stringify({ prefixes: paths }),
      });
      if (!res.ok)
        this.logger.warn(`remove from ${bucket}: ${await describe(res)}`);
      for (const p of paths) this.signed.delete(`${bucket}/${p}`);
    } catch (error) {
      this.logger.warn(`remove from ${bucket}: ${(error as Error).message}`);
    }
  }
}

/** postgres://postgres.<ref>:…@…pooler.supabase.com or db.<ref>.supabase.co → https://<ref>.supabase.co */
function projectUrlFrom(connection: string | undefined) {
  if (!connection) return undefined;
  try {
    const u = new URL(connection.trim());
    const ref =
      u.username.split('.')[1] ??
      u.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
    return ref ? `https://${ref}.supabase.co` : undefined;
  } catch {
    return undefined;
  }
}

const encodePath = (path: string) =>
  path.split('/').map(encodeURIComponent).join('/');

async function describe(res: Response) {
  const text = await res.text().catch(() => '');
  return `HTTP ${res.status} ${text.slice(0, 200)}`;
}
