import { StyleSheet } from 'react-native';

import { themeVersion } from '@/constants/theme';

/**
 * `StyleSheet.create`, made again from the current colours whenever the theme changes:
 * `styles.x` always reads the version for the theme in use. Write the styles as a
 * function: `const styles = themedStyles(() => ({ root: { backgroundColor: Colors.background } }))`.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function themedStyles<T extends Styles>(make: () => T): Readonly<T> {
  let made = StyleSheet.create(make());
  let madeFor = themeVersion();
  return new Proxy({} as Readonly<T>, {
    get(_, key) {
      if (madeFor !== themeVersion()) {
        made = StyleSheet.create(make());
        madeFor = themeVersion();
      }
      return (made as Record<string | symbol, unknown>)[key];
    },
  });
}
