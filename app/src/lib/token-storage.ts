import * as SecureStore from 'expo-secure-store';

const KEY = 'piccap.token';

/** Keychain / Keystore on devices. */
export const tokenStorage = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (value: string) => SecureStore.setItemAsync(KEY, value),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
