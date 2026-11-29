/** Small settings kept in the browser. */
export const prefs = {
  get: async (key: string) =>
    typeof localStorage === 'undefined' ? null : localStorage.getItem(`piccap.${key}`),
  set: async (key: string, value: string) => localStorage.setItem(`piccap.${key}`, value),
};
