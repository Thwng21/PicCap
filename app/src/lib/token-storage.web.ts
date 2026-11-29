const KEY = 'piccap.token';

/** expo-secure-store has no web implementation: the browser keeps the token in localStorage. */
export const tokenStorage = {
  get: async () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)),
  set: async (value: string) => localStorage.setItem(KEY, value),
  clear: async () => localStorage.removeItem(KEY),
};
