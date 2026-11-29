import type { FrameCustom } from '@/lib/types';

/**
 * PicCap Up's animated frames (the server keeps the same ids: be/src/account/up-frames.ts).
 * Each is a ring in its colours with bright streaks running around it; some add a
 * little emoji at the corners.
 */
export interface FrameSpec {
  id: string;
  name: string;
  /** The ring, as a gradient (2–4 stops). */
  colors: string[];
  /** The light that runs around the ring. */
  runner: string;
  /** How many streaks chase each other around (0: none, a traveller runs instead). */
  runners: 0 | 1 | 2 | 3;
  /** One lap, in ms. */
  lapMs: number;
  /** The ring itself breathes (glows brighter and dimmer). */
  pulse?: boolean;
  /** At the corners. */
  emojis?: string[];
  /** Special frames: something running around the frame, with a body or a trail behind. */
  traveler?: Traveler;
}

export interface Traveler {
  /** Who leads. */
  lead: string;
  /**
   * How the lead emoji is drawn facing: 'left' (most animals: mirrored to face where it
   * goes), 'right', 'up-right' (🚀), or 'front' (stays upright, no turning).
   */
  faces: 'left' | 'right' | 'up-right' | 'front';
  /** Behind it, in order: an emoji, or a round scale of a colour (a body). */
  trail: ({ emoji: string } | { dot: string })[];
  /** Space between one part and the next, as a share of the lead's size. */
  spacing: number;
  /** How many go around, evenly spaced (default 1). */
  count?: number;
  /**
   * Drawn instead of emoji: 'dragon' and 'snake' get a whole body (head, scales, spikes,
   * legs); the others a soft trail behind the lead.
   */
  style?: 'dragon' | 'snake' | 'rainbow' | 'flame' | 'rocket' | 'water';
}

const body = (colors: string[], n: number) =>
  Array.from({ length: n }, (_, i) => ({ dot: colors[i % colors.length] }));

export const UP_FRAMES: FrameSpec[] = [
  {
    id: 'gold',
    name: 'Vàng hoàng gia',
    colors: ['#FFE27A', '#FFB347', '#FFE27A'],
    runner: '#FFFFFF',
    runners: 1,
    lapMs: 3200,
  },
  {
    id: 'rainbow',
    name: 'Cầu vồng',
    colors: ['#FF5C7A', '#FFB347', '#FFE27A', '#43E5A0', '#4CC3FF', '#A66BFF'],
    runner: '#FFFFFF',
    runners: 2,
    lapMs: 4200,
  },
  {
    id: 'neon-pink',
    name: 'Neon hồng',
    colors: ['#FF2E88', '#FF6FB5'],
    runner: '#FFE3F1',
    runners: 2,
    lapMs: 2400,
    pulse: true,
  },
  {
    id: 'neon-blue',
    name: 'Neon xanh',
    colors: ['#00E5FF', '#3D9BFF'],
    runner: '#E0FBFF',
    runners: 2,
    lapMs: 2400,
    pulse: true,
  },
  {
    id: 'fire',
    name: 'Lửa cháy',
    colors: ['#FF3D00', '#FF8A3D', '#FFD25C'],
    runner: '#FFF4C2',
    runners: 3,
    lapMs: 1800,
    pulse: true,
    emojis: ['🔥'],
  },
  {
    id: 'ice',
    name: 'Băng giá',
    colors: ['#B8F1FF', '#4CC3FF', '#E8FBFF'],
    runner: '#FFFFFF',
    runners: 1,
    lapMs: 3800,
    emojis: ['❄️'],
  },
  {
    id: 'sakura',
    name: 'Anh đào',
    colors: ['#FFB7D5', '#FF6FB5', '#FFE0EE'],
    runner: '#FFFFFF',
    runners: 2,
    lapMs: 4000,
    emojis: ['🌸'],
  },
  {
    id: 'tet',
    name: 'Tết đỏ vàng',
    colors: ['#E8202A', '#FFC53D', '#E8202A'],
    runner: '#FFF2B3',
    runners: 2,
    lapMs: 3000,
    emojis: ['🧧', '🌼'],
  },
  {
    id: 'christmas',
    name: 'Giáng sinh',
    colors: ['#E8202A', '#FFFFFF', '#2ED67A', '#FFFFFF'],
    runner: '#FFF6C2',
    runners: 3,
    lapMs: 3600,
    emojis: ['🎄', '❄️'],
  },
  {
    id: 'halloween',
    name: 'Halloween',
    colors: ['#FF8A3D', '#7B2FF7', '#FF8A3D'],
    runner: '#FFE0B3',
    runners: 2,
    lapMs: 2800,
    pulse: true,
    emojis: ['🎃', '🦇'],
  },
  {
    id: 'valentine',
    name: 'Valentine',
    colors: ['#FF4D6D', '#FF8FAB', '#FF4D6D'],
    runner: '#FFFFFF',
    runners: 2,
    lapMs: 3000,
    pulse: true,
    emojis: ['💗'],
  },
  {
    id: 'ocean',
    name: 'Đại dương',
    colors: ['#00B4D8', '#0077B6', '#90E0EF'],
    runner: '#E6FCFF',
    runners: 2,
    lapMs: 4400,
    emojis: ['🌊'],
  },
  {
    id: 'forest',
    name: 'Rừng xanh',
    colors: ['#2ED67A', '#0F9D58', '#B8F5C9'],
    runner: '#F0FFF4',
    runners: 1,
    lapMs: 4200,
    emojis: ['🍃'],
  },
  {
    id: 'galaxy',
    name: 'Thiên hà',
    colors: ['#7B2FF7', '#3D9BFF', '#FF6FB5', '#7B2FF7'],
    runner: '#FFFFFF',
    runners: 3,
    lapMs: 5200,
    emojis: ['✨', '🪐'],
  },
  {
    id: 'sunset',
    name: 'Hoàng hôn',
    colors: ['#FF7F66', '#FF5C7A', '#A66BFF'],
    runner: '#FFF0E0',
    runners: 1,
    lapMs: 3600,
  },
  {
    id: 'candy',
    name: 'Kẹo ngọt',
    colors: ['#FFB7D5', '#B8E1FF', '#FFF3B0', '#C9B8FF'],
    runner: '#FFFFFF',
    runners: 3,
    lapMs: 3400,
    emojis: ['🍭'],
  },
  {
    id: 'kitty',
    name: 'Mèo con',
    colors: ['#FFC9DE', '#FFFFFF', '#FFC9DE'],
    runner: '#FF6FB5',
    runners: 2,
    lapMs: 3600,
    emojis: ['🐾', '🐱'],
  },
  {
    id: 'music',
    name: 'Âm nhạc',
    colors: ['#8E7CFF', '#FF5C7A', '#8E7CFF'],
    runner: '#FFFFFF',
    runners: 3,
    lapMs: 2200,
    pulse: true,
    emojis: ['🎵', '🎶'],
  },
  {
    id: 'diamond',
    name: 'Kim cương',
    colors: ['#FFFFFF', '#B8C6DB', '#FFFFFF', '#E0E7FF'],
    runner: '#FFFFFF',
    runners: 2,
    lapMs: 2600,
    emojis: ['💎'],
  },
  {
    id: 'thunder',
    name: 'Sấm sét',
    colors: ['#FFE600', '#3D5AFE', '#FFE600'],
    runner: '#FFFFFF',
    runners: 3,
    lapMs: 1500,
    pulse: true,
    emojis: ['⚡'],
  },
  // Special frames: something runs around the edge.
  {
    id: 'dragon',
    name: 'Rồng thần',
    colors: ['#E8202A', '#FFC53D', '#E8202A'],
    runner: '#FFF2B3',
    runners: 0,
    lapMs: 7000,
    traveler: { lead: '🐉', faces: 'left', trail: [], spacing: 0, style: 'dragon' },
  },
  {
    id: 'snake',
    name: 'Rắn may mắn',
    colors: ['#2ED67A', '#FFC53D', '#2ED67A'],
    runner: '#F0FFF4',
    runners: 0,
    lapMs: 8000,
    traveler: { lead: '🐍', faces: 'left', trail: [], spacing: 0, style: 'snake' },
  },
  {
    id: 'phoenix',
    name: 'Phượng hoàng lửa',
    colors: ['#FF3D00', '#FFB347', '#FF3D00'],
    runner: '#FFF4C2',
    runners: 0,
    lapMs: 5000,
    pulse: true,
    traveler: { lead: '🦅', faces: 'left', trail: [], spacing: 0, style: 'flame' },
  },
  {
    id: 'koi',
    name: 'Cá chép vượt vũ môn',
    colors: ['#FF8A3D', '#00B4D8', '#FF8A3D'],
    runner: '#E6FCFF',
    runners: 0,
    lapMs: 7500,
    traveler: { lead: '🐟', faces: 'left', trail: [], spacing: 0, style: 'water' },
  },
  {
    id: 'train',
    name: 'Tàu lửa',
    colors: ['#3D9BFF', '#FFB347', '#3D9BFF'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 9000,
    traveler: {
      lead: '🚂',
      faces: 'left',
      trail: [{ emoji: '🚃' }, { emoji: '🚃' }, { emoji: '🚃' }],
      spacing: 0.92,
    },
  },
  {
    id: 'cat-mouse',
    name: 'Mèo đuổi chuột',
    colors: ['#FFC9DE', '#FFE27A', '#FFC9DE'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 5500,
    traveler: { lead: '🐁', faces: 'left', trail: [{ emoji: '🐈' }], spacing: 1.8 },
  },
  {
    id: 'unicorn',
    name: 'Kỳ lân cầu vồng',
    colors: ['#FF6FB5', '#8E7CFF', '#4CC3FF'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 6500,
    traveler: { lead: '🦄', faces: 'left', trail: [], spacing: 0, style: 'rainbow' },
  },
  {
    id: 'shark',
    name: 'Cá mập',
    colors: ['#0077B6', '#90E0EF', '#0077B6'],
    runner: '#E6FCFF',
    runners: 0,
    lapMs: 6000,
    traveler: { lead: '🦈', faces: 'left', trail: [], spacing: 0, style: 'water' },
  },
  {
    id: 'rocket',
    name: 'Tên lửa',
    colors: ['#7B2FF7', '#3D9BFF', '#7B2FF7'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 4000,
    traveler: { lead: '🚀', faces: 'up-right', trail: [], spacing: 0, style: 'rocket' },
  },
  {
    id: 'bee',
    name: 'Ong chăm chỉ',
    colors: ['#FFD25C', '#2ED67A', '#FFD25C'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 6500,
    emojis: ['🌼', '🌻'],
    traveler: { lead: '🐝', faces: 'left', trail: body(['#FFD25C'], 7), spacing: 0.4 },
  },
  {
    id: 'butterfly',
    name: 'Bướm xuân',
    colors: ['#FFB7D5', '#B8F5C9', '#FFB7D5'],
    runner: '#FFFFFF',
    runners: 0,
    lapMs: 9000,
    traveler: {
      lead: '🦋',
      faces: 'front',
      trail: [{ emoji: '🌸' }, { emoji: '🌸' }],
      spacing: 0.9,
      count: 2,
    },
  },
];

export const frameById = (id: string | null | undefined) =>
  UP_FRAMES.find((f) => f.id === id) ?? UP_FRAMES[0];

/** Besides the ready-made frames: your own design, or none at all. */
export const CUSTOM_FRAME = 'custom';
export const NO_FRAME = 'none';

/** Seconds per lap for "Tốc độ chạy". */
export const CUSTOM_SPEEDS = { slow: 16000, normal: 10000, fast: 6000 } as const;

export const DEFAULT_CUSTOM: FrameCustom = {
  text: 'PicCap',
  textColor: '#FFFFFF',
  ringColor: '#FF5C7A',
  emoji: '✨',
  speed: 'normal',
};

/** The colours to pick from, for the words and the ring. */
export const CUSTOM_COLORS = [
  '#FFFFFF',
  '#111111',
  '#FFE27A',
  '#FFB347',
  '#FF5C7A',
  '#FF2E88',
  '#E8202A',
  '#A66BFF',
  '#6B7BFF',
  '#4CC3FF',
  '#43E5A0',
  '#2ED67A',
];
export const CUSTOM_EMOJIS = ['✨', '❤️', '⭐', '🔥', '🌸', '🎵', '💎', '🍀', '🦋', '☀️', '🌙', ''];

/** A ready-made look for your own frame: ring of your colour, a streak in white. */
export const customSpec = (c: FrameCustom): FrameSpec => ({
  id: CUSTOM_FRAME,
  name: 'Viền của bạn',
  colors: [c.ringColor, lighten(c.ringColor, 0.45), c.ringColor],
  runner: '#FFFFFF',
  runners: 0,
  lapMs: CUSTOM_SPEEDS[c.speed],
});

function lighten(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v + (255 - v) * k);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(ch);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
