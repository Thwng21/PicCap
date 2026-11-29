import * as SecureStore from 'expo-secure-store';

const KEY = 'piccap.theme';

/**
 * Read at startup, before any screen's styles are made: the keychain can be read
 * synchronously, so the very first frame already has the chosen colours.
 */
export function readThemeSync(): unknown {
  try {
    const raw = SecureStore.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function writeTheme(value: unknown) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(value));
}
