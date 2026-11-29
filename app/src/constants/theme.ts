import '@/global.css';

import { readThemeSync } from '@/lib/theme-store';
import { cleanTheme, isLight, mix, withAlpha, type ThemeChoice } from './themes';

/** The look picked in Hồ sơ → Giao diện (the default until then). Changes in place. */
export const Theme: ThemeChoice = { ...cleanTheme(readThemeSync()) };

function paletteFor(t: ThemeChoice) {
  const bg = t.background;
  return {
    background: bg,
    /** Behind whole screens: see-through when a pattern is on, so it shows. */
    screen: t.pattern === 'none' ? bg : 'transparent',
    surface: mix(bg, '#FFFFFF', 0.065),
    surfaceRaised: mix(bg, '#FFFFFF', 0.115),
    border: mix(bg, '#FFFFFF', 0.16),
    text: '#FFFFFF',
    textSecondary: '#A1A1AE',
    textMuted: '#6B6B78',
    accent: t.accent,
    accentSoft: withAlpha(t.accent, 0.16),
    /** Text on the accent colour (dark on a light accent). */
    onAccent: isLight(t.accent) ? '#111114' : '#FFFFFF',
    danger: '#FF4D4F',
    overlay: 'rgba(0, 0, 0, 0.45)',
  };
}

/**
 * PicCap is dark-first: photos pop on a near-black background. The background and
 * accent come from the chosen theme; surfaces are the background, a little lighter.
 * The values change in place when a new theme is applied (see applyTheme); styles made
 * with `themedStyles` are made again from them.
 */
export const Colors: Readonly<ReturnType<typeof paletteFor>> = paletteFor(Theme);

let version = 0;
const listeners = new Set<() => void>();

/** Bumped each time a theme is applied: themed styles and the app's root follow it. */
export const themeVersion = () => version;

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Switches the whole app to `next` right away: no restart. */
export function applyTheme(next: ThemeChoice) {
  Object.assign(Theme, next);
  Object.assign(Colors, paletteFor(Theme));
  Gradients.brand = [Theme.accent, mix(Theme.accent, '#FFB35C', 0.4)];
  version++;
  for (const l of listeners) l();
}

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 10,
  md: 16,
  lg: 28,
  /** The rounded square that frames the camera and every photo. */
  photo: 44,
  pill: 999,
} as const;

/**
 * A screen's root on a wide window (the laptop layout): a centred column instead of
 * stretching edge to edge. Phones are narrower, so it changes nothing there.
 */
export const screenColumn = {
  flex: 1,
  width: '100%',
  maxWidth: 760,
  alignSelf: 'center',
} as const;

/** Brand gradients (start → end), for buttons, the logo and welcome art. */
export const Gradients: {
  brand: readonly [string, string];
  dusk: readonly [string, string];
  ocean: readonly [string, string];
  mint: readonly [string, string];
  sun: readonly [string, string];
} = {
  /** The accent, warming a little toward its end (follows the theme). */
  brand: [Theme.accent, mix(Theme.accent, '#FFB35C', 0.4)],
  dusk: ['#A66BFF', '#FF5C7A'],
  ocean: ['#3DD5F3', '#6B7BFF'],
  mint: ['#43E5A0', '#2BB3C0'],
  sun: ['#FFD25C', '#FF8A5C'],
};

/** Quick reactions shown under a friend's moment. */
export const QUICK_REACTIONS = ['💛', '😂', '😍', '🔥', '😮', '👏'] as const;
