import { Platform, useWindowDimensions } from 'react-native';

/** Wider than this (on web), the app uses the laptop layout: sidebar and columns. */
export const DESKTOP_MIN_WIDTH = 1000;
export const SIDEBAR_WIDTH = 232;

/** True on a laptop or desktop browser window wide enough for the two-column layout. */
export function useDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH;
}
