/**
 * Photobooth: several photos combined into one square picture. Layouts place the
 * photos (in unit coordinates, 0–1 of the square); themes paint the background, the
 * card behind the photos, the label, and decorations (stickers) on the border. Skia
 * draws them (see components/photobooth-studio); the pickers draw small previews from
 * the same numbers.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoothSlot extends Box {
  /** Corner radius, in units of the square. */
  r: number;
  /** Polaroid-style: the photo sits on its own card, turned by `rotate` degrees. */
  polaroid?: { rotate: number };
}

export interface BoothLayout {
  id: string;
  name: string;
  /** The card the photos sit on (none for polaroids, which each have their own). */
  card?: Box & { r: number };
  slots: BoothSlot[];
  /** Where the date label goes. */
  label: Box;
}

/** Big photos, slim borders: about 2–3 % of the square around and between them. */
export const BOOTH_LAYOUTS: BoothLayout[] = [
  {
    id: 'duo',
    name: 'Đôi',
    card: { x: 0.02, y: 0.12, w: 0.96, h: 0.76, r: 0.03 },
    slots: [
      { x: 0.04, y: 0.15, w: 0.455, h: 0.6, r: 0.015 },
      { x: 0.505, y: 0.15, w: 0.455, h: 0.6, r: 0.015 },
    ],
    label: { x: 0.02, y: 0.77, w: 0.96, h: 0.09 },
  },
  {
    id: 'strip3',
    name: 'Dải 3',
    card: { x: 0.25, y: 0.02, w: 0.5, h: 0.96, r: 0.02 },
    slots: [
      { x: 0.28, y: 0.045, w: 0.44, h: 0.27, r: 0.01 },
      { x: 0.28, y: 0.33, w: 0.44, h: 0.27, r: 0.01 },
      { x: 0.28, y: 0.615, w: 0.44, h: 0.27, r: 0.01 },
    ],
    label: { x: 0.25, y: 0.89, w: 0.5, h: 0.07 },
  },
  {
    id: 'row3',
    name: 'Hàng 3',
    card: { x: 0.02, y: 0.1, w: 0.96, h: 0.8, r: 0.03 },
    slots: [
      { x: 0.04, y: 0.13, w: 0.3, h: 0.62, r: 0.015 },
      { x: 0.35, y: 0.13, w: 0.3, h: 0.62, r: 0.015 },
      { x: 0.66, y: 0.13, w: 0.3, h: 0.62, r: 0.015 },
    ],
    label: { x: 0.02, y: 0.77, w: 0.96, h: 0.1 },
  },
  {
    id: 'big1',
    name: '1 lớn 2 nhỏ',
    card: { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.035 },
    slots: [
      { x: 0.04, y: 0.04, w: 0.58, h: 0.82, r: 0.02 },
      { x: 0.64, y: 0.04, w: 0.32, h: 0.405, r: 0.02 },
      { x: 0.64, y: 0.455, w: 0.32, h: 0.405, r: 0.02 },
    ],
    label: { x: 0.02, y: 0.87, w: 0.96, h: 0.09 },
  },
  {
    id: 'polaroid3',
    name: 'Polaroid',
    slots: [
      { x: 0.05, y: 0.06, w: 0.42, h: 0.42, r: 0, polaroid: { rotate: -8 } },
      { x: 0.52, y: 0.09, w: 0.42, h: 0.42, r: 0, polaroid: { rotate: 6 } },
      { x: 0.28, y: 0.43, w: 0.42, h: 0.42, r: 0, polaroid: { rotate: -2 } },
    ],
    label: { x: 0, y: 0.93, w: 1, h: 0.06 },
  },
  {
    id: 'grid4',
    name: 'Lưới 4',
    card: { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.035 },
    slots: [
      { x: 0.04, y: 0.04, w: 0.45, h: 0.415, r: 0.02 },
      { x: 0.51, y: 0.04, w: 0.45, h: 0.415, r: 0.02 },
      { x: 0.04, y: 0.475, w: 0.45, h: 0.415, r: 0.02 },
      { x: 0.51, y: 0.475, w: 0.45, h: 0.415, r: 0.02 },
    ],
    label: { x: 0.02, y: 0.895, w: 0.96, h: 0.07 },
  },
  {
    id: 'strip4',
    name: 'Dải 4',
    card: { x: 0.29, y: 0.015, w: 0.42, h: 0.97, r: 0.02 },
    slots: [
      { x: 0.31, y: 0.035, w: 0.38, h: 0.2, r: 0.008 },
      { x: 0.31, y: 0.245, w: 0.38, h: 0.2, r: 0.008 },
      { x: 0.31, y: 0.455, w: 0.38, h: 0.2, r: 0.008 },
      { x: 0.31, y: 0.665, w: 0.38, h: 0.2, r: 0.008 },
    ],
    label: { x: 0.29, y: 0.88, w: 0.42, h: 0.07 },
  },
  {
    id: 'mosaic4',
    name: 'Ghép 4',
    card: { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.035 },
    slots: [
      { x: 0.04, y: 0.04, w: 0.92, h: 0.5, r: 0.02 },
      { x: 0.04, y: 0.56, w: 0.297, h: 0.31, r: 0.015 },
      { x: 0.352, y: 0.56, w: 0.297, h: 0.31, r: 0.015 },
      { x: 0.663, y: 0.56, w: 0.297, h: 0.31, r: 0.015 },
    ],
    label: { x: 0.02, y: 0.88, w: 0.96, h: 0.08 },
  },
  {
    id: 'grid6',
    name: 'Lưới 6',
    card: { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.035 },
    slots: [
      { x: 0.04, y: 0.04, w: 0.297, h: 0.415, r: 0.015 },
      { x: 0.352, y: 0.04, w: 0.297, h: 0.415, r: 0.015 },
      { x: 0.663, y: 0.04, w: 0.297, h: 0.415, r: 0.015 },
      { x: 0.04, y: 0.475, w: 0.297, h: 0.415, r: 0.015 },
      { x: 0.352, y: 0.475, w: 0.297, h: 0.415, r: 0.015 },
      { x: 0.663, y: 0.475, w: 0.297, h: 0.415, r: 0.015 },
    ],
    label: { x: 0.02, y: 0.895, w: 0.96, h: 0.07 },
  },
];

/** Rows of equal photos on a full card, from `top` down to `bottom`. */
function rows(counts: number[], top = 0.04, bottom = 0.875, gap = 0.015, r = 0.015): BoothSlot[] {
  const h = (bottom - top - gap * (counts.length - 1)) / counts.length;
  return counts.flatMap((n, row) => {
    const w = (0.92 - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({
      x: 0.04 + i * (w + gap),
      y: top + row * (h + gap),
      w,
      h,
      r,
    }));
  });
}
const FULL_CARD = { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.035 };
const FULL_LABEL = { x: 0.02, y: 0.885, w: 0.96, h: 0.08 };

/** Ten more layouts: 2 to 9 photos, grids, strips and scattered polaroids. */
const MORE_LAYOUTS: BoothLayout[] = [
  {
    id: 'stack2',
    name: 'Chồng 2',
    card: { x: 0.12, y: 0.02, w: 0.76, h: 0.96, r: 0.03 },
    slots: [
      { x: 0.15, y: 0.045, w: 0.7, h: 0.4, r: 0.015 },
      { x: 0.15, y: 0.46, w: 0.7, h: 0.4, r: 0.015 },
    ],
    label: { x: 0.12, y: 0.88, w: 0.76, h: 0.08 },
  },
  {
    id: 'polaroid2',
    name: 'Polaroid đôi',
    slots: [
      { x: 0.05, y: 0.1, w: 0.44, h: 0.44, r: 0, polaroid: { rotate: -7 } },
      { x: 0.5, y: 0.34, w: 0.44, h: 0.44, r: 0, polaroid: { rotate: 6 } },
    ],
    label: { x: 0, y: 0.93, w: 1, h: 0.06 },
  },
  {
    id: 'top1',
    name: '1 lớn 2 dưới',
    card: FULL_CARD,
    slots: [
      { x: 0.04, y: 0.04, w: 0.92, h: 0.5, r: 0.02 },
      { x: 0.04, y: 0.555, w: 0.4525, h: 0.32, r: 0.015 },
      { x: 0.5075, y: 0.555, w: 0.4525, h: 0.32, r: 0.015 },
    ],
    label: FULL_LABEL,
  },
  {
    id: 'wide3',
    name: 'Dọc 3',
    card: { x: 0.14, y: 0.02, w: 0.72, h: 0.96, r: 0.03 },
    slots: [
      { x: 0.17, y: 0.04, w: 0.66, h: 0.265, r: 0.012 },
      { x: 0.17, y: 0.315, w: 0.66, h: 0.265, r: 0.012 },
      { x: 0.17, y: 0.59, w: 0.66, h: 0.265, r: 0.012 },
    ],
    label: { x: 0.14, y: 0.875, w: 0.72, h: 0.08 },
  },
  {
    id: 'polaroid4',
    name: 'Polaroid 4',
    slots: [
      { x: 0.07, y: 0.05, w: 0.36, h: 0.36, r: 0, polaroid: { rotate: -6 } },
      { x: 0.55, y: 0.04, w: 0.36, h: 0.36, r: 0, polaroid: { rotate: 5 } },
      { x: 0.06, y: 0.48, w: 0.36, h: 0.36, r: 0, polaroid: { rotate: 4 } },
      { x: 0.56, y: 0.48, w: 0.36, h: 0.36, r: 0, polaroid: { rotate: -5 } },
    ],
    label: { x: 0, y: 0.93, w: 1, h: 0.06 },
  },
  {
    id: 'grid5',
    name: 'Ghép 5',
    card: FULL_CARD,
    slots: [
      { x: 0.04, y: 0.04, w: 0.4525, h: 0.44, r: 0.015 },
      { x: 0.5075, y: 0.04, w: 0.4525, h: 0.44, r: 0.015 },
      ...rows([3], 0.495, 0.875),
    ],
    label: FULL_LABEL,
  },
  {
    id: 'center5',
    name: 'Giữa 5',
    card: FULL_CARD,
    slots: [
      { x: 0.04, y: 0.04, w: 0.27, h: 0.41, r: 0.015 },
      { x: 0.04, y: 0.465, w: 0.27, h: 0.41, r: 0.015 },
      { x: 0.325, y: 0.04, w: 0.35, h: 0.835, r: 0.02 },
      { x: 0.69, y: 0.04, w: 0.27, h: 0.41, r: 0.015 },
      { x: 0.69, y: 0.465, w: 0.27, h: 0.41, r: 0.015 },
    ],
    label: FULL_LABEL,
  },
  {
    id: 'twin-strip6',
    name: 'Hai dải',
    card: { x: 0.06, y: 0.02, w: 0.88, h: 0.96, r: 0.03 },
    slots: [0.1, 0.525].flatMap((x) =>
      [0.04, 0.315, 0.59].map((y) => ({ x, y, w: 0.375, h: 0.26, r: 0.01 })),
    ),
    label: { x: 0.06, y: 0.875, w: 0.88, h: 0.08 },
  },
  {
    id: 'grid8',
    name: 'Lưới 8',
    card: FULL_CARD,
    slots: rows([4, 4]),
    label: FULL_LABEL,
  },
  {
    id: 'grid9',
    name: 'Lưới 9',
    card: FULL_CARD,
    slots: rows([3, 3, 3], 0.04, 0.875, 0.012, 0.012),
    label: FULL_LABEL,
  },
];

BOOTH_LAYOUTS.push(...MORE_LAYOUTS);

/** A layout with room for exactly `count` photos if there is one, else the closest bigger. */
export function layoutForCount(count: number): BoothLayout {
  const exact = BOOTH_LAYOUTS.find((l) => l.slots.length === count);
  if (exact) return exact;
  const bigger = BOOTH_LAYOUTS.filter((l) => l.slots.length > count).sort(
    (a, b) => a.slots.length - b.slots.length,
  );
  return bigger[0] ?? BOOTH_LAYOUTS[BOOTH_LAYOUTS.length - 1];
}

/** Around a polaroid's photo: the border, thicker at the bottom. */
export const POLAROID_PAD = { side: 0.022, top: 0.022, bottom: 0.08 };

export type BoothBackground =
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; colors: [string, string] }
  | { kind: 'dots'; color: string; dot: string }
  | { kind: 'checker'; a: string; b: string }
  | { kind: 'stripes'; a: string; b: string };

/** A sticker drawn on the theme's border (same units as placed stickers). */
export interface BoothDecor {
  id: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface BoothTheme {
  id: string;
  name: string;
  background: BoothBackground;
  /** The card (or polaroid frame) behind the photos. */
  card: string;
  /** The date label. */
  text: string;
  /** Film-style holes down both sides of the card. */
  sprockets?: string;
  /** Stickers on the border, drawn over the edges of the card and photos. */
  decor?: BoothDecor[];
}

const deg = (d: number) => (d * Math.PI) / 180;
/** The same sticker in all four corners, tilted outwards. */
const corners = (id: string, scale = 0.13, inset = 0.06): BoothDecor[] => [
  { id, x: inset, y: inset, scale, rotation: deg(-18) },
  { id, x: 1 - inset, y: inset, scale, rotation: deg(18) },
  { id, x: inset, y: 1 - inset, scale, rotation: deg(18) },
  { id, x: 1 - inset, y: 1 - inset, scale, rotation: deg(-18) },
];

/** Holiday borders: Christmas, Tết, Halloween, Mid-Autumn, lion dance. */
const FESTIVE_THEMES: BoothTheme[] = [
  {
    id: 'christmas',
    name: 'Giáng sinh',
    background: { kind: 'stripes', a: '#1b6e2f', b: '#2f9e44' },
    card: '#ffffff',
    text: '#c92a2a',
    decor: [
      { id: 'xmas-tree', x: 0.08, y: 0.9, scale: 0.15, rotation: 0 },
      { id: 'gift', x: 0.92, y: 0.92, scale: 0.13, rotation: deg(8) },
      { id: 'santa-hat', x: 0.1, y: 0.05, scale: 0.2, rotation: deg(-22) },
      { id: 'candy-cane', x: 0.93, y: 0.1, scale: 0.07, rotation: deg(20) },
      { id: 'snowflake', x: 0.5, y: 0.025, scale: 0.07, rotation: 0 },
    ],
  },
  {
    id: 'winter',
    name: 'Mùa đông',
    background: { kind: 'gradient', colors: ['#74c0fc', '#e7f5ff'] },
    card: '#ffffff',
    text: '#1c7ed6',
    decor: [
      ...corners('snowflake', 0.11, 0.055),
      { id: 'snowflake', x: 0.5, y: 0.03, scale: 0.06, rotation: deg(15) },
      { id: 'snowflake', x: 0.5, y: 0.97, scale: 0.06, rotation: deg(30) },
    ],
  },
  {
    id: 'tet',
    name: 'Tết',
    background: { kind: 'gradient', colors: ['#c92a2a', '#f76707'] },
    card: '#fff6e0',
    text: '#c92a2a',
    decor: [
      { id: 'hoa-mai', x: 0.14, y: 0.06, scale: 0.3, rotation: deg(-6) },
      { id: 'hoa-mai', x: 0.86, y: 0.06, scale: 0.3, rotation: deg(186) },
      { id: 'phao', x: 0.95, y: 0.5, scale: 0.08, rotation: deg(6) },
      { id: 'li-xi', x: 0.07, y: 0.91, scale: 0.09, rotation: deg(-14) },
      { id: 'lantern', x: 0.93, y: 0.9, scale: 0.1, rotation: deg(8) },
    ],
  },
  {
    id: 'tet-food',
    name: 'Bánh chưng, bánh tét',
    background: { kind: 'stripes', a: '#fff3bf', b: '#ffe8a3' },
    card: '#ffffff',
    text: '#2b8a3e',
    decor: [
      { id: 'banh-chung', x: 0.09, y: 0.9, scale: 0.15, rotation: deg(-8) },
      { id: 'banh-tet', x: 0.88, y: 0.93, scale: 0.2, rotation: deg(-6) },
      { id: 'hoa-mai', x: 0.5, y: 0.04, scale: 0.32, rotation: 0 },
      { id: 'li-xi', x: 0.07, y: 0.08, scale: 0.08, rotation: deg(-12) },
      { id: 'li-xi', x: 0.93, y: 0.08, scale: 0.08, rotation: deg(12) },
    ],
  },
  {
    id: 'halloween',
    name: 'Halloween',
    background: { kind: 'gradient', colors: ['#2b0f3a', '#e8590c'] },
    card: '#1b1b1f',
    text: '#ff922b',
    decor: [
      { id: 'pumpkin', x: 0.09, y: 0.91, scale: 0.15, rotation: deg(-8) },
      { id: 'pumpkin', x: 0.91, y: 0.92, scale: 0.12, rotation: deg(10) },
      { id: 'bat', x: 0.12, y: 0.06, scale: 0.17, rotation: deg(-12) },
      { id: 'bat', x: 0.86, y: 0.08, scale: 0.13, rotation: deg(14) },
      { id: 'ghost', x: 0.5, y: 0.04, scale: 0.08, rotation: 0 },
    ],
  },
  {
    id: 'mid-autumn',
    name: 'Trung thu',
    background: { kind: 'gradient', colors: ['#1d2671', '#c33764'] },
    card: '#fff8e7',
    text: '#ffd43b',
    decor: [
      { id: 'moon', x: 0.9, y: 0.09, scale: 0.15, rotation: 0 },
      { id: 'star-lantern', x: 0.09, y: 0.09, scale: 0.13, rotation: deg(-10) },
      { id: 'mooncake', x: 0.09, y: 0.91, scale: 0.12, rotation: 0 },
      { id: 'lantern', x: 0.92, y: 0.9, scale: 0.09, rotation: deg(6) },
    ],
  },
  {
    id: 'lanterns',
    name: 'Lồng đèn',
    background: { kind: 'dots', color: '#7a0c0c', dot: '#c0392b' },
    card: '#fff4d6',
    text: '#ffd43b',
    decor: [
      { id: 'lantern', x: 0.12, y: 0.06, scale: 0.09, rotation: deg(-4) },
      { id: 'lantern', x: 0.37, y: 0.04, scale: 0.07, rotation: deg(3) },
      { id: 'lantern', x: 0.63, y: 0.04, scale: 0.07, rotation: deg(-3) },
      { id: 'lantern', x: 0.88, y: 0.06, scale: 0.09, rotation: deg(4) },
      { id: 'star-lantern', x: 0.08, y: 0.91, scale: 0.11, rotation: deg(-12) },
      { id: 'star-lantern', x: 0.92, y: 0.91, scale: 0.11, rotation: deg(12) },
    ],
  },
  {
    id: 'lion-dance',
    name: 'Múa lân',
    background: { kind: 'stripes', a: '#ffd43b', b: '#ffa94d' },
    card: '#ffffff',
    text: '#c92a2a',
    decor: [
      { id: 'lion-dance', x: 0.5, y: 0.91, scale: 0.2, rotation: 0 },
      { id: 'phao', x: 0.06, y: 0.13, scale: 0.08, rotation: deg(-8) },
      { id: 'phao', x: 0.94, y: 0.13, scale: 0.08, rotation: deg(8) },
      { id: 'lantern', x: 0.08, y: 0.9, scale: 0.08, rotation: 0 },
      { id: 'lantern', x: 0.92, y: 0.9, scale: 0.08, rotation: 0 },
    ],
  },
];

/** Through the year: New Year, 8/3, spring, 1/6, summer, graduation, autumn, 20/10, 20/11, birthdays. */
const SEASONAL_THEMES: BoothTheme[] = [
  {
    id: 'birthday',
    name: 'Sinh nhật',
    background: { kind: 'dots', color: '#fff0f6', dot: '#fcc2d7' },
    card: '#ffffff',
    text: '#e64980',
    decor: [
      { id: 'birthday-cake', x: 0.5, y: 0.93, scale: 0.14, rotation: 0 },
      { id: 'balloons', x: 0.08, y: 0.12, scale: 0.14, rotation: deg(-10) },
      { id: 'balloons', x: 0.92, y: 0.12, scale: 0.14, rotation: deg(10) },
      { id: 'party-hat', x: 0.09, y: 0.91, scale: 0.1, rotation: deg(-18) },
      { id: 'confetti', x: 0.88, y: 0.92, scale: 0.2, rotation: deg(10) },
    ],
  },
  {
    id: 'new-year',
    name: 'Năm mới',
    background: { kind: 'gradient', colors: ['#0b1d51', '#5f3dc4'] },
    card: '#ffffff',
    text: '#ffd43b',
    decor: [
      { id: 'firework', x: 0.1, y: 0.09, scale: 0.18, rotation: 0 },
      { id: 'firework', x: 0.9, y: 0.1, scale: 0.15, rotation: deg(30) },
      { id: 'confetti', x: 0.5, y: 0.035, scale: 0.3, rotation: 0 },
      { id: 'sparkles', x: 0.08, y: 0.92, scale: 0.1, rotation: 0 },
      { id: 'firework', x: 0.92, y: 0.91, scale: 0.13, rotation: deg(-20) },
    ],
  },
  {
    id: 'womens-day',
    name: 'Quốc tế Phụ nữ 8/3',
    background: { kind: 'gradient', colors: ['#ffdeeb', '#e5dbff'] },
    card: '#ffffff',
    text: '#d6336c',
    decor: [
      { id: 'tulip', x: 0.07, y: 0.9, scale: 0.09, rotation: deg(-12) },
      { id: 'tulip', x: 0.13, y: 0.92, scale: 0.08, rotation: deg(8) },
      { id: 'tulip', x: 0.93, y: 0.9, scale: 0.09, rotation: deg(12) },
      { id: 'hearts', x: 0.9, y: 0.1, scale: 0.12, rotation: deg(10) },
      { id: 'bow', x: 0.5, y: 0.03, scale: 0.12, rotation: 0 },
    ],
  },
  {
    id: 'sakura',
    name: 'Hoa anh đào',
    background: { kind: 'solid', color: '#fff0f3' },
    card: '#ffffff',
    text: '#e64980',
    decor: [
      { id: 'sakura', x: 0.18, y: 0.05, scale: 0.38, rotation: deg(-4) },
      { id: 'sakura', x: 0.82, y: 0.95, scale: 0.38, rotation: deg(176) },
      { id: 'sparkles', x: 0.93, y: 0.07, scale: 0.08, rotation: 0 },
    ],
  },
  {
    id: 'childrens-day',
    name: 'Thiếu nhi 1/6',
    background: { kind: 'checker', a: '#e7f5ff', b: '#fff9db' },
    card: '#ffffff',
    text: '#1c7ed6',
    decor: [
      { id: 'kite', x: 0.9, y: 0.1, scale: 0.12, rotation: deg(15) },
      { id: 'balloons', x: 0.08, y: 0.11, scale: 0.13, rotation: deg(-8) },
      { id: 'bear', x: 0.5, y: 0.03, scale: 0.26, rotation: 0 },
      { id: 'sun', x: 0.09, y: 0.91, scale: 0.12, rotation: 0 },
      { id: 'confetti', x: 0.88, y: 0.93, scale: 0.18, rotation: 0 },
    ],
  },
  {
    id: 'summer',
    name: 'Mùa hè',
    background: { kind: 'gradient', colors: ['#3bc9db', '#ffe066'] },
    card: '#ffffff',
    text: '#0b7285',
    decor: [
      { id: 'sun', x: 0.9, y: 0.09, scale: 0.15, rotation: 0 },
      { id: 'palm', x: 0.08, y: 0.88, scale: 0.14, rotation: 0 },
      { id: 'beach-ball', x: 0.92, y: 0.92, scale: 0.1, rotation: 0 },
      { id: 'heart-glasses', x: 0.12, y: 0.06, scale: 0.16, rotation: deg(-14) },
    ],
  },
  {
    id: 'graduation',
    name: 'Tốt nghiệp',
    background: { kind: 'stripes', a: '#212529', b: '#343a40' },
    card: '#ffffff',
    text: '#ffd43b',
    decor: [
      { id: 'grad-cap', x: 0.12, y: 0.06, scale: 0.2, rotation: deg(-16) },
      { id: 'diploma', x: 0.88, y: 0.93, scale: 0.18, rotation: deg(-8) },
      { id: 'sparkles', x: 0.9, y: 0.08, scale: 0.1, rotation: 0 },
      { id: 'confetti', x: 0.1, y: 0.93, scale: 0.18, rotation: 0 },
    ],
  },
  {
    id: 'autumn',
    name: 'Mùa thu',
    background: { kind: 'gradient', colors: ['#ffe8cc', '#ffc078'] },
    card: '#fffaf0',
    text: '#d9480f',
    decor: [
      { id: 'maple-leaf', x: 0.07, y: 0.07, scale: 0.12, rotation: deg(-20) },
      { id: 'maple-leaf', x: 0.15, y: 0.04, scale: 0.08, rotation: deg(25) },
      { id: 'maple-leaf', x: 0.93, y: 0.92, scale: 0.12, rotation: deg(160) },
      { id: 'maple-leaf', x: 0.85, y: 0.96, scale: 0.07, rotation: deg(-30) },
      { id: 'mooncake', x: 0.92, y: 0.08, scale: 0.08, rotation: 0 },
    ],
  },
  {
    id: 'vn-womens-day',
    name: 'Phụ nữ VN 20/10',
    background: { kind: 'stripes', a: '#fff0f6', b: '#ffdeeb' },
    card: '#ffffff',
    text: '#c2255c',
    decor: [
      { id: 'rose', x: 0.07, y: 0.9, scale: 0.1, rotation: deg(-14) },
      { id: 'rose', x: 0.93, y: 0.9, scale: 0.1, rotation: deg(14) },
      { id: 'rose', x: 0.5, y: 0.95, scale: 0.08, rotation: 0 },
      { id: 'hearts', x: 0.08, y: 0.09, scale: 0.11, rotation: deg(-10) },
      { id: 'crown', x: 0.92, y: 0.06, scale: 0.11, rotation: deg(16) },
    ],
  },
  {
    id: 'teachers-day',
    name: 'Nhà giáo 20/11',
    background: { kind: 'solid', color: '#e7f5ff' },
    card: '#ffffff',
    text: '#1864ab',
    decor: [
      { id: 'book', x: 0.1, y: 0.92, scale: 0.16, rotation: deg(-8) },
      { id: 'pencil', x: 0.86, y: 0.95, scale: 0.18, rotation: deg(-12) },
      { id: 'tulip', x: 0.92, y: 0.09, scale: 0.08, rotation: deg(14) },
      { id: 'rose', x: 0.08, y: 0.09, scale: 0.08, rotation: deg(-14) },
      { id: 'grad-cap', x: 0.5, y: 0.035, scale: 0.14, rotation: 0 },
    ],
  },
];

/** Twenty more borders, decorated with the everyday stickers. */
const MORE_THEMES: BoothTheme[] = [
  {
    id: 'boba-time',
    name: 'Trà sữa',
    background: { kind: 'stripes', a: '#f3d9b1', b: '#ecc999' },
    card: '#fffaf0',
    text: '#8a5a2b',
    decor: [
      { id: 'boba', x: 0.07, y: 0.88, scale: 0.12, rotation: deg(-10) },
      { id: 'boba', x: 0.93, y: 0.1, scale: 0.1, rotation: deg(12) },
      { id: 'heart-sparkle', x: 0.08, y: 0.08, scale: 0.1, rotation: deg(-8) },
      { id: 'stars', x: 0.92, y: 0.92, scale: 0.1, rotation: 0 },
    ],
  },
  {
    id: 'coffee-date',
    name: 'Cà phê',
    background: { kind: 'solid', color: '#d7b899' },
    card: '#fff8ef',
    text: '#6b3e1f',
    decor: [
      { id: 'coffee', x: 0.08, y: 0.9, scale: 0.13, rotation: deg(-8) },
      { id: 'donut', x: 0.92, y: 0.08, scale: 0.12, rotation: deg(14) },
      { id: 'cake-slice', x: 0.92, y: 0.92, scale: 0.12, rotation: deg(6) },
    ],
  },
  {
    id: 'fruit-party',
    name: 'Trái cây',
    background: { kind: 'dots', color: '#fff5f5', dot: '#ffc9c9' },
    card: '#ffffff',
    text: '#e03131',
    decor: [
      { id: 'strawberry', x: 0.07, y: 0.08, scale: 0.1, rotation: deg(-14) },
      { id: 'cherries', x: 0.93, y: 0.08, scale: 0.11, rotation: deg(10) },
      { id: 'watermelon', x: 0.1, y: 0.93, scale: 0.16, rotation: deg(-6) },
      { id: 'avocado', x: 0.93, y: 0.9, scale: 0.09, rotation: deg(12) },
    ],
  },
  {
    id: 'rainbow-day',
    name: 'Cầu vồng',
    background: { kind: 'gradient', colors: ['#a5d8ff', '#ffd6e0'] },
    card: '#ffffff',
    text: '#7048e8',
    decor: [
      { id: 'rainbow', x: 0.5, y: 0.04, scale: 0.28, rotation: 0 },
      { id: 'cloud', x: 0.08, y: 0.92, scale: 0.14, rotation: 0 },
      { id: 'cloud', x: 0.92, y: 0.9, scale: 0.12, rotation: 0 },
      { id: 'sun-face', x: 0.92, y: 0.08, scale: 0.12, rotation: deg(10) },
    ],
  },
  {
    id: 'night-sky',
    name: 'Đêm trăng',
    background: { kind: 'gradient', colors: ['#0b1d51', '#2c3e8c'] },
    card: '#f1f3ff',
    text: '#ffe066',
    decor: [
      { id: 'crescent', x: 0.08, y: 0.08, scale: 0.13, rotation: deg(-10) },
      { id: 'stars', x: 0.92, y: 0.08, scale: 0.12, rotation: 0 },
      { id: 'stars', x: 0.92, y: 0.92, scale: 0.1, rotation: deg(20) },
      { id: 'sparkles', x: 0.08, y: 0.92, scale: 0.1, rotation: 0 },
    ],
  },
  {
    id: 'love-letter',
    name: 'Thư tình',
    background: { kind: 'solid', color: '#ffe3ec' },
    card: '#ffffff',
    text: '#e64980',
    decor: [
      { id: 'speech-heart', x: 0.09, y: 0.08, scale: 0.13, rotation: deg(-8) },
      { id: 'heart-arrow', x: 0.9, y: 0.07, scale: 0.16, rotation: deg(10) },
      { id: 'kiss', x: 0.9, y: 0.93, scale: 0.12, rotation: deg(-12) },
      { id: 'heart-big', x: 0.08, y: 0.92, scale: 0.1, rotation: deg(-10) },
    ],
  },
  {
    id: 'sweet-heart',
    name: 'Tim hồng',
    background: { kind: 'checker', a: '#ffffff', b: '#ffd6e0' },
    card: '#ffffff',
    text: '#ff5c7a',
    decor: corners('heart-outline', 0.1, 0.06),
  },
  {
    id: 'emoji-fun',
    name: 'Biểu cảm',
    background: { kind: 'solid', color: '#fff3bf' },
    card: '#ffffff',
    text: '#f08c00',
    decor: [
      { id: 'face-lol', x: 0.07, y: 0.07, scale: 0.11, rotation: deg(-14) },
      { id: 'face-love', x: 0.93, y: 0.07, scale: 0.11, rotation: deg(12) },
      { id: 'face-cool', x: 0.07, y: 0.93, scale: 0.11, rotation: deg(10) },
      { id: 'face-wink', x: 0.93, y: 0.93, scale: 0.11, rotation: deg(-10) },
    ],
  },
  {
    id: 'cool-kid',
    name: 'Ngầu',
    background: { kind: 'stripes', a: '#212529', b: '#343a40' },
    card: '#f8f9fa',
    text: '#ffd43b',
    decor: [
      { id: 'lightning', x: 0.06, y: 0.1, scale: 0.07, rotation: deg(-12) },
      { id: 'flame', x: 0.93, y: 0.9, scale: 0.09, rotation: deg(8) },
      { id: 'star-glasses', x: 0.5, y: 0.035, scale: 0.2, rotation: 0 },
      { id: 'face-cool', x: 0.08, y: 0.92, scale: 0.1, rotation: deg(10) },
    ],
  },
  {
    id: 'music-vibe',
    name: 'Âm nhạc',
    background: { kind: 'gradient', colors: ['#7048e8', '#e64980'] },
    card: '#ffffff',
    text: '#ffffff',
    decor: [
      { id: 'headphones', x: 0.5, y: 0.04, scale: 0.16, rotation: 0 },
      { id: 'music-notes', x: 0.08, y: 0.9, scale: 0.13, rotation: deg(-10) },
      { id: 'music-notes', x: 0.92, y: 0.12, scale: 0.11, rotation: deg(12) },
    ],
  },
  {
    id: 'kawaii-cat',
    name: 'Mèo hồng',
    background: { kind: 'dots', color: '#fff0f6', dot: '#fcc2d7' },
    card: '#ffffff',
    text: '#d6336c',
    decor: [
      { id: 'kitty-face', x: 0.5, y: 0.045, scale: 0.13, rotation: 0 },
      { id: 'paws', x: 0.09, y: 0.92, scale: 0.13, rotation: deg(-10) },
      { id: 'paws', x: 0.91, y: 0.92, scale: 0.13, rotation: deg(14) },
    ],
  },
  {
    id: 'pond',
    name: 'Ao ếch',
    background: { kind: 'solid', color: '#d3f9d8' },
    card: '#ffffff',
    text: '#2b8a3e',
    decor: [
      { id: 'frog', x: 0.09, y: 0.92, scale: 0.14, rotation: deg(-6) },
      { id: 'butterfly', x: 0.92, y: 0.08, scale: 0.12, rotation: deg(14) },
      { id: 'butterfly', x: 0.08, y: 0.08, scale: 0.08, rotation: deg(-18) },
    ],
  },
  {
    id: 'chick-sunny',
    name: 'Gà con',
    background: { kind: 'gradient', colors: ['#fff9db', '#ffe066'] },
    card: '#ffffff',
    text: '#e67700',
    decor: [
      { id: 'chick', x: 0.09, y: 0.91, scale: 0.12, rotation: deg(-8) },
      { id: 'sun-face', x: 0.91, y: 0.09, scale: 0.13, rotation: deg(10) },
      { id: 'cloud', x: 0.1, y: 0.07, scale: 0.12, rotation: 0 },
    ],
  },
  {
    id: 'butterfly-garden',
    name: 'Vườn bướm',
    background: { kind: 'gradient', colors: ['#e5dbff', '#d3f9d8'] },
    card: '#ffffff',
    text: '#7048e8',
    decor: [
      { id: 'flower-crown', x: 0.5, y: 0.03, scale: 0.36, rotation: 0 },
      { id: 'butterfly', x: 0.08, y: 0.9, scale: 0.12, rotation: deg(-12) },
      { id: 'butterfly', x: 0.92, y: 0.92, scale: 0.1, rotation: deg(16) },
    ],
  },
  {
    id: 'retro-camera',
    name: 'Máy ảnh',
    background: { kind: 'checker', a: '#ffe8cc', b: '#fff4e6' },
    card: '#ffffff',
    text: '#e8590c',
    decor: [
      { id: 'camera-retro', x: 0.09, y: 0.09, scale: 0.13, rotation: deg(-10) },
      { id: 'stars', x: 0.92, y: 0.08, scale: 0.1, rotation: 0 },
      { id: 'sparkles', x: 0.92, y: 0.92, scale: 0.1, rotation: deg(20) },
    ],
  },
  {
    id: 'pizza-night',
    name: 'Pizza',
    background: { kind: 'checker', a: '#ffffff', b: '#ffc9c9' },
    card: '#ffffff',
    text: '#c92a2a',
    decor: [
      { id: 'pizza', x: 0.08, y: 0.91, scale: 0.13, rotation: deg(-12) },
      { id: 'pizza', x: 0.92, y: 0.09, scale: 0.11, rotation: deg(160) },
      { id: 'boba', x: 0.93, y: 0.9, scale: 0.09, rotation: deg(10) },
    ],
  },
  {
    id: 'ice-cream',
    name: 'Kem mát',
    background: { kind: 'stripes', a: '#d0ebff', b: '#e7f5ff' },
    card: '#ffffff',
    text: '#1c7ed6',
    decor: [
      { id: 'ice-cream', x: 0.07, y: 0.88, scale: 0.08, rotation: deg(-10) },
      { id: 'ice-cream', x: 0.93, y: 0.12, scale: 0.07, rotation: deg(14) },
      { id: 'donut', x: 0.08, y: 0.08, scale: 0.1, rotation: deg(-8) },
      { id: 'cherries', x: 0.92, y: 0.92, scale: 0.09, rotation: deg(8) },
    ],
  },
  {
    id: 'fairy',
    name: 'Tiên nữ',
    background: { kind: 'gradient', colors: ['#f3d9fa', '#d0bfff'] },
    card: '#ffffff',
    text: '#862e9c',
    decor: [
      { id: 'tiara', x: 0.5, y: 0.035, scale: 0.16, rotation: 0 },
      { id: 'heart-sparkle', x: 0.08, y: 0.92, scale: 0.1, rotation: deg(-8) },
      { id: 'butterfly', x: 0.92, y: 0.92, scale: 0.1, rotation: deg(12) },
      { id: 'sparkles', x: 0.08, y: 0.08, scale: 0.1, rotation: 0 },
    ],
  },
  {
    id: 'gentleman',
    name: 'Quý ông',
    background: { kind: 'solid', color: '#e9ecef' },
    card: '#ffffff',
    text: '#343a40',
    decor: [
      { id: 'cap', x: 0.5, y: 0.04, scale: 0.2, rotation: 0 },
      { id: 'mustache', x: 0.5, y: 0.975, scale: 0.18, rotation: 0 },
      { id: 'round-glasses', x: 0.09, y: 0.92, scale: 0.14, rotation: deg(-10) },
    ],
  },
  {
    id: 'sweet-dreams',
    name: 'Ngủ ngon',
    background: { kind: 'gradient', colors: ['#364fc7', '#9775fa'] },
    card: '#f8f9ff',
    text: '#ffffff',
    decor: [
      { id: 'face-sleepy', x: 0.08, y: 0.08, scale: 0.11, rotation: deg(-10) },
      { id: 'crescent', x: 0.92, y: 0.08, scale: 0.11, rotation: deg(10) },
      { id: 'cloud', x: 0.9, y: 0.92, scale: 0.14, rotation: 0 },
      { id: 'stars', x: 0.08, y: 0.92, scale: 0.09, rotation: 0 },
    ],
  },
];

export const BOOTH_THEMES: BoothTheme[] = [
  {
    id: 'pink',
    name: 'Hồng',
    background: { kind: 'solid', color: '#ffd6e0' },
    card: '#ffffff',
    text: '#ff5c7a',
  },
  ...FESTIVE_THEMES,
  ...SEASONAL_THEMES,
  {
    id: 'valentine',
    name: 'Tim yêu',
    background: { kind: 'gradient', colors: ['#ffafbd', '#ffc3a0'] },
    card: '#ffffff',
    text: '#ff3d6e',
    decor: [
      ...corners('hearts', 0.14),
      { id: 'heart-glasses', x: 0.5, y: 0.035, scale: 0.16, rotation: 0 },
    ],
  },
  {
    id: 'starry',
    name: 'Bầu trời sao',
    background: { kind: 'gradient', colors: ['#1e1b4b', '#6d28d9'] },
    card: '#f8f5ff',
    text: '#ffffff',
    decor: [
      ...corners('sparkles', 0.12),
      { id: 'halo', x: 0.5, y: 0.03, scale: 0.18, rotation: 0 },
    ],
  },
  {
    id: 'garden',
    name: 'Vườn hoa',
    background: { kind: 'solid', color: '#d9f2d0' },
    card: '#fffdf5',
    text: '#3f8f4f',
    decor: [
      { id: 'flowers', x: 0.25, y: 0.035, scale: 0.34, rotation: deg(-4) },
      { id: 'flowers', x: 0.75, y: 0.035, scale: 0.34, rotation: deg(4) },
      { id: 'flowers', x: 0.5, y: 0.97, scale: 0.4, rotation: deg(180) },
    ],
  },
  {
    id: 'teddy',
    name: 'Gấu bông',
    background: { kind: 'stripes', a: '#f3e2c7', b: '#ead2ad' },
    card: '#fff7ea',
    text: '#8a5a2b',
    decor: [
      { id: 'bear', x: 0.5, y: 0.03, scale: 0.3, rotation: 0 },
      { id: 'bow', x: 0.08, y: 0.94, scale: 0.13, rotation: deg(-15) },
      { id: 'bow', x: 0.92, y: 0.94, scale: 0.13, rotation: deg(15) },
    ],
  },
  {
    id: 'princess',
    name: 'Công chúa',
    background: { kind: 'dots', color: '#fff0f5', dot: '#ffb3c7' },
    card: '#ffffff',
    text: '#ff5c7a',
    decor: [
      { id: 'crown', x: 0.5, y: 0.04, scale: 0.17, rotation: 0 },
      { id: 'sparkles', x: 0.07, y: 0.07, scale: 0.1, rotation: 0 },
      { id: 'sparkles', x: 0.93, y: 0.93, scale: 0.1, rotation: deg(20) },
      { id: 'bow', x: 0.93, y: 0.07, scale: 0.12, rotation: deg(20) },
    ],
  },
  {
    id: 'party',
    name: 'Tiệc tùng',
    background: { kind: 'checker', a: '#ffffff', b: '#ffe27a' },
    card: '#ffffff',
    text: '#d9a400',
    decor: [
      { id: 'crown', x: 0.08, y: 0.06, scale: 0.13, rotation: deg(-20) },
      { id: 'sparkles', x: 0.93, y: 0.07, scale: 0.12, rotation: 0 },
      { id: 'hearts', x: 0.08, y: 0.93, scale: 0.12, rotation: deg(10) },
      { id: 'sparkles', x: 0.92, y: 0.93, scale: 0.12, rotation: deg(30) },
    ],
  },
  {
    id: 'kitty',
    name: 'Mèo con',
    background: { kind: 'solid', color: '#e8e4ff' },
    card: '#ffffff',
    text: '#6d5bd0',
    decor: [
      { id: 'cat-ears', x: 0.5, y: 0.02, scale: 0.36, rotation: 0 },
      { id: 'whiskers', x: 0.5, y: 0.975, scale: 0.3, rotation: 0 },
      { id: 'blush', x: 0.5, y: 0.93, scale: 0.5, rotation: 0 },
    ],
  },
  {
    id: 'film',
    name: 'Phim',
    background: { kind: 'solid', color: '#1b1b1f' },
    card: '#0b0b0d',
    text: '#f2f2f2',
    sprockets: '#f2f2f2',
  },
  {
    id: 'cream',
    name: 'Kem',
    background: { kind: 'solid', color: '#efe3cc' },
    card: '#fffaf0',
    text: '#8a5a2b',
  },
  {
    id: 'sky',
    name: 'Trời xanh',
    background: { kind: 'gradient', colors: ['#a1c4fd', '#c2e9fb'] },
    card: '#ffffff',
    text: '#3a6fc4',
  },
  {
    id: 'sunset',
    name: 'Hoàng hôn',
    background: { kind: 'gradient', colors: ['#b07dff', '#ff5c7a'] },
    card: '#ffffff',
    text: '#ffffff',
  },
  ...MORE_THEMES,
  {
    id: 'mint',
    name: 'Bạc hà',
    background: { kind: 'stripes', a: '#c9f2e3', b: '#b4ead6' },
    card: '#2b2b33',
    text: '#2b2b33',
  },
];

/** "PicCap · 29.11.2026" under the photos. */
export function boothLabel(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `PicCap · ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}
