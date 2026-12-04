import { Platform } from 'react-native';

import { ThemeBackdrop } from './theme-backdrop';

/**
 * The theme's background inside a screen shown as a modal sheet on phones. Such a sheet
 * sits apart from the backdrop drawn behind the other screens, so without its own it
 * shows the system's plain white. (On the web these screens are cards: nothing needed.)
 */
export function SheetBackdrop() {
  if (Platform.OS === 'web') return null;
  return <ThemeBackdrop />;
}
