const KEY = 'piccap.theme';

export function readThemeSync(): unknown {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function writeTheme(value: unknown) {
  localStorage.setItem(KEY, JSON.stringify(value));
}
