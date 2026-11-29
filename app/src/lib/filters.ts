/**
 * Photo filters as stacks of colour layers blended over the picture, plus an optional
 * vignette. The same definition is drawn two ways:
 *
 * - over the live camera, as views with `mixBlendMode` (Expo Go can't touch camera frames);
 * - into the photo and its previews, by Skia with the same blend modes.
 *
 * Both follow the W3C compositing formulas, so what you see while framing is what you get.
 */
export type BlendMode =
  'multiply' | 'screen' | 'overlay' | 'soft-light' | 'lighten' | 'darken' | 'saturation' | 'color';

export interface FilterLayer {
  color: string;
  blend: BlendMode;
  opacity: number;
}

export interface PhotoFilter {
  id: string;
  name: string;
  layers: FilterLayer[];
  /** Darkens the corners (0–1), for the moodier looks. */
  vignette?: number;
  /** A colour that stands for the filter in pickers. */
  swatch: string;
}

/** Where the vignette starts darkening, as a fraction of the centre-to-corner distance. */
export const VIGNETTE_START = 0.55;

export const FILTERS: PhotoFilter[] = [
  { id: 'original', name: 'Gốc', layers: [], swatch: '#9A9AA6' },
  {
    id: 'sunny',
    name: 'Nắng',
    layers: [{ color: '#FF9A3C', blend: 'soft-light', opacity: 0.55 }],
    swatch: '#FFB347',
  },
  {
    id: 'ocean',
    name: 'Biển',
    layers: [{ color: '#3A8DFF', blend: 'soft-light', opacity: 0.5 }],
    swatch: '#4FA3FF',
  },
  {
    id: 'vivid',
    name: 'Rực rỡ',
    layers: [
      { color: '#FF2D55', blend: 'saturation', opacity: 0.3 },
      { color: '#808080', blend: 'overlay', opacity: 0.35 },
    ],
    swatch: '#FF2D55',
  },
  {
    id: 'blush',
    name: 'Hồng',
    layers: [{ color: '#FF5C7A', blend: 'soft-light', opacity: 0.55 }],
    swatch: '#FF7A93',
  },
  {
    id: 'film',
    name: 'Phim',
    layers: [
      { color: '#24453F', blend: 'lighten', opacity: 0.45 },
      { color: '#F2E6C8', blend: 'multiply', opacity: 0.3 },
    ],
    vignette: 0.35,
    swatch: '#7FA99B',
  },
  {
    id: 'retro',
    name: 'Hoài niệm',
    layers: [{ color: '#8A5A2B', blend: 'color', opacity: 0.7 }],
    vignette: 0.45,
    swatch: '#B07D4F',
  },
  {
    id: 'mono',
    name: 'Đen trắng',
    layers: [{ color: '#808080', blend: 'saturation', opacity: 1 }],
    swatch: '#D9D9D9',
  },
  {
    id: 'noir',
    name: 'Đêm',
    layers: [
      { color: '#808080', blend: 'saturation', opacity: 1 },
      { color: '#000000', blend: 'soft-light', opacity: 0.5 },
    ],
    vignette: 0.6,
    swatch: '#3A3A44',
  },
];

export const ORIGINAL = FILTERS[0];

/** The CSS radial-gradient for a vignette, used over the live camera. */
export const vignetteGradient = (strength: number) =>
  `radial-gradient(circle farthest-corner at 50% 50%, rgba(0,0,0,0) ${VIGNETTE_START * 100}%, rgba(0,0,0,${strength}) 100%)`;
