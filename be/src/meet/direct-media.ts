import type { SupabaseStorage } from '../common/supabase-storage.js';
import { parseMediaUrl } from '../common/uploads.js';

/**
 * A stored "/media/<bucket>/<path>" as a signed link straight to the storage. The meet
 * page may be served through a free ngrok tunnel, which answers its own image requests
 * with a warning page; links that skip the tunnel always load. Anything else is kept.
 */
export async function directMedia(
  storage: SupabaseStorage,
  url: string | null,
): Promise<string | null> {
  const stored = url ? parseMediaUrl(url) : null;
  if (!stored) return url;
  try {
    return await storage.signedUrl(stored.bucket, stored.path);
  } catch {
    return url;
  }
}
