import { Platform } from 'react-native';

/**
 * A friend invite opened before signing in. On the web an invite link is
 * `<site>/add/<username>`; signed out, the app shows the welcome screen instead and
 * the address is gone. So the username is kept here until the visitor has logged in
 * or made an account, then the app opens the friends page and that person.
 */
const KEY = 'piccap.pendingInvite';
/** An invite left unfinished for longer than this is forgotten. */
const TTL_MS = 60 * 60 * 1000;

const storage = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' ? window.localStorage : null;

/** Keeps the username if this page was opened on an invite link (`/add/<username>`). */
export function rememberInviteFromUrl() {
  const store = storage();
  if (!store) return;
  const m = window.location.pathname.match(/^\/add\/([^/?#]+)\/?$/);
  if (!m) return;
  try {
    store.setItem(KEY, JSON.stringify({ username: decodeURIComponent(m[1]), at: Date.now() }));
  } catch {}
}

/** The invite waiting to be opened, if any; it is forgotten once read. */
export function takePendingInvite(): string | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    store.removeItem(KEY);
    if (!raw) return null;
    const { username, at } = JSON.parse(raw) as { username?: string; at?: number };
    if (!username || !at || Date.now() - at > TTL_MS) return null;
    return username;
  } catch {
    return null;
  }
}
