import * as SecureStore from 'expo-secure-store';

/** Small settings kept on the device (the keychain is the store Expo Go has built in). */
export const prefs = {
  get: (key: string) => SecureStore.getItemAsync(`piccap.${key}`),
  set: (key: string, value: string) => SecureStore.setItemAsync(`piccap.${key}`, value),
};
