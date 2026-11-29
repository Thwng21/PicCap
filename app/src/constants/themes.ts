/**
 * The choices for the app's look (Hồ sơ → Giao diện): a background colour, a pattern
 * over it, and an accent colour. Pure data and colour maths: no imports, so the theme
 * can be worked out before anything else loads.
 */

export type PatternId =
  | 'none'
  | 'glow'
  | 'aurora'
  | 'dots'
  | 'stars'
  | 'waves'
  // Cute, made of emoji, many for a season or a holiday.
  | 'tet'
  | 'apricot'
  | 'sakura'
  | 'valentine'
  | 'summer'
  | 'mid-autumn'
  | 'halloween'
  | 'autumn'
  | 'christmas'
  | 'snow'
  | 'party'
  | 'cats'
  | 'space'
  | 'candy'
  | 'clouds'
  | 'forest'
  | 'strawberry'
  | 'music';

export interface ThemeChoice {
  background: string;
  accent: string;
  pattern: PatternId;
}

export const BACKGROUNDS = [
  { id: '#0B0B0F', name: 'Đêm' },
  { id: '#000000', name: 'Đen tuyền' },
  { id: '#081320', name: 'Đại dương' },
  { id: '#0A0F24', name: 'Xanh đêm' },
  { id: '#061716', name: 'Lục bảo' },
  { id: '#08150F', name: 'Rừng thông' },
  { id: '#170910', name: 'Rượu vang' },
  { id: '#1E0707', name: 'Đỏ Tết' },
  { id: '#1A0B16', name: 'Hồng mận' },
  { id: '#110B1E', name: 'Tím than' },
  { id: '#160C24', name: 'Tím mộng' },
  { id: '#16110B', name: 'Cà phê' },
  { id: '#1A0D08', name: 'Nâu đất' },
  { id: '#141821', name: 'Xám đá' },
] as const;

/** Dark or deep enough for white text on them (light accents are left out). */
export const ACCENTS = [
  { id: '#FF5C7A', name: 'Hồng' },
  { id: '#FF6FB5', name: 'Hồng phấn' },
  { id: '#E8506E', name: 'Đỏ son' },
  { id: '#FF4D4D', name: 'Đỏ tươi' },
  { id: '#FF7F66', name: 'Cam đào' },
  { id: '#FF8A3D', name: 'Cam' },
  { id: '#E89B0C', name: 'Hổ phách' },
  { id: '#2ED67A', name: 'Xanh lá' },
  { id: '#2BD4C4', name: 'Ngọc' },
  { id: '#4CC3FF', name: 'Xanh trời' },
  { id: '#3D9BFF', name: 'Xanh dương' },
  { id: '#8E7CFF', name: 'Oải hương' },
  { id: '#A66BFF', name: 'Tím' },
] as const;

export type PatternGroup = 'basic' | 'holiday' | 'season' | 'cute';

/** Emoji patterns: what's scattered, and whether some of it falls, rises or stays. */
export interface EmojiPatternSpec {
  emojis: string[];
  motion: 'fall' | 'rise' | 'still';
  /** A soft wash of colour over the background (top, bottom), rgba. */
  wash?: [string, string];
}

export const EMOJI_PATTERNS: Partial<Record<PatternId, EmojiPatternSpec>> = {
  tet: {
    emojis: ['🧧', '🏮', '🌼', '✨', '🎆', '🐍'],
    motion: 'fall',
    wash: ['rgba(255,60,60,0.18)', 'rgba(255,200,60,0.10)'],
  },
  apricot: {
    emojis: ['🌼', '🌼', '🌸', '✨'],
    motion: 'fall',
    wash: ['rgba(255,205,60,0.14)', 'rgba(0,0,0,0)'],
  },
  sakura: {
    emojis: ['🌸', '🌸', '💮', '🌷'],
    motion: 'fall',
    wash: ['rgba(255,140,190,0.16)', 'rgba(0,0,0,0)'],
  },
  valentine: {
    emojis: ['💗', '💕', '💖', '🌹', '💌'],
    motion: 'rise',
    wash: ['rgba(255,80,140,0.14)', 'rgba(255,80,140,0.06)'],
  },
  summer: {
    emojis: ['🌊', '🐚', '☀️', '🍉', '🏝️', '🐠'],
    motion: 'still',
    wash: ['rgba(60,200,255,0.14)', 'rgba(60,220,200,0.08)'],
  },
  'mid-autumn': {
    emojis: ['🏮', '🌕', '🐇', '🥮', '⭐'],
    motion: 'still',
    wash: ['rgba(255,170,60,0.16)', 'rgba(0,0,0,0)'],
  },
  halloween: {
    emojis: ['🎃', '🦇', '👻', '🕸️', '🍬'],
    motion: 'still',
    wash: ['rgba(255,120,30,0.14)', 'rgba(140,60,220,0.10)'],
  },
  autumn: {
    emojis: ['🍁', '🍂', '🍁', '🌰'],
    motion: 'fall',
    wash: ['rgba(255,140,40,0.14)', 'rgba(0,0,0,0)'],
  },
  christmas: {
    emojis: ['❄️', '🎄', '🎁', '⛄', '🦌', '❄️'],
    motion: 'fall',
    wash: ['rgba(255,80,80,0.10)', 'rgba(60,200,120,0.10)'],
  },
  snow: {
    emojis: ['❄️', '❄️', '❅', '❆'],
    motion: 'fall',
    wash: ['rgba(150,200,255,0.12)', 'rgba(0,0,0,0)'],
  },
  party: {
    emojis: ['🎉', '🎈', '🎂', '🎊', '🥳', '🎁'],
    motion: 'rise',
    wash: ['rgba(255,190,60,0.12)', 'rgba(170,100,255,0.10)'],
  },
  cats: {
    emojis: ['🐾', '🐱', '🐾', '😺', '🧶'],
    motion: 'still',
    wash: ['rgba(255,150,200,0.10)', 'rgba(0,0,0,0)'],
  },
  space: {
    emojis: ['🪐', '🌙', '✨', '🚀', '⭐', '☄️'],
    motion: 'still',
    wash: ['rgba(120,90,255,0.14)', 'rgba(0,0,0,0)'],
  },
  candy: {
    emojis: ['🍬', '🍭', '🧁', '🍩', '🍦'],
    motion: 'still',
    wash: ['rgba(255,120,200,0.14)', 'rgba(120,200,255,0.08)'],
  },
  clouds: {
    emojis: ['☁️', '⭐', '☁️', '🌙', '✨'],
    motion: 'still',
    wash: ['rgba(120,180,255,0.14)', 'rgba(0,0,0,0)'],
  },
  forest: {
    emojis: ['🌿', '🍃', '🍀', '🌱', '🍄'],
    motion: 'fall',
    wash: ['rgba(60,220,120,0.12)', 'rgba(0,0,0,0)'],
  },
  strawberry: {
    emojis: ['🍓', '🐻', '🍓', '🌷', '🍰'],
    motion: 'still',
    wash: ['rgba(255,90,120,0.12)', 'rgba(0,0,0,0)'],
  },
  music: {
    emojis: ['🎵', '🎶', '🎧', '🎤', '🎸'],
    motion: 'rise',
    wash: ['rgba(140,120,255,0.14)', 'rgba(255,92,122,0.08)'],
  },
};

export const PATTERNS: { id: PatternId; name: string; detail: string; group: PatternGroup }[] = [
  { id: 'none', name: 'Trơn', detail: 'Chỉ màu nền', group: 'basic' },
  { id: 'glow', name: 'Ánh sáng', detail: 'Quầng sáng màu nhấn', group: 'basic' },
  { id: 'aurora', name: 'Cực quang', detail: 'Mảng màu trôi chậm', group: 'basic' },
  { id: 'dots', name: 'Chấm bi', detail: 'Lưới chấm tinh tế', group: 'basic' },
  { id: 'stars', name: 'Bầu trời sao', detail: 'Sao lấp lánh', group: 'basic' },
  { id: 'waves', name: 'Chuyển sắc', detail: 'Dải màu chéo', group: 'basic' },
  { id: 'tet', name: 'Tết', detail: 'Lì xì, đèn lồng, pháo hoa', group: 'holiday' },
  { id: 'apricot', name: 'Hoa mai', detail: 'Mai vàng rơi', group: 'holiday' },
  { id: 'valentine', name: 'Valentine', detail: 'Tim bay lên', group: 'holiday' },
  { id: 'mid-autumn', name: 'Trung thu', detail: 'Đèn lồng, trăng, thỏ ngọc', group: 'holiday' },
  { id: 'halloween', name: 'Halloween', detail: 'Bí ngô, dơi, ma nhỏ', group: 'holiday' },
  { id: 'christmas', name: 'Giáng sinh', detail: 'Tuyết, cây thông, quà', group: 'holiday' },
  { id: 'party', name: 'Sinh nhật', detail: 'Bóng bay, bánh kem', group: 'holiday' },
  { id: 'sakura', name: 'Xuân anh đào', detail: 'Cánh hoa rơi', group: 'season' },
  { id: 'summer', name: 'Hè biển xanh', detail: 'Sóng, vỏ sò, dưa hấu', group: 'season' },
  { id: 'autumn', name: 'Thu lá vàng', detail: 'Lá phong rơi', group: 'season' },
  { id: 'snow', name: 'Đông tuyết', detail: 'Bông tuyết rơi', group: 'season' },
  { id: 'forest', name: 'Rừng xanh', detail: 'Lá non bay', group: 'season' },
  { id: 'cats', name: 'Mèo con', detail: 'Dấu chân mèo', group: 'cute' },
  { id: 'strawberry', name: 'Dâu & gấu', detail: 'Dâu tây, gấu nhỏ', group: 'cute' },
  { id: 'candy', name: 'Kẹo ngọt', detail: 'Kẹo, bánh, kem', group: 'cute' },
  { id: 'clouds', name: 'Mây kawaii', detail: 'Mây, sao, trăng', group: 'cute' },
  { id: 'space', name: 'Vũ trụ', detail: 'Hành tinh, tên lửa', group: 'cute' },
  { id: 'music', name: 'Âm nhạc', detail: 'Nốt nhạc bay', group: 'cute' },
];

export const PATTERN_GROUPS: { id: PatternGroup; name: string }[] = [
  { id: 'holiday', name: 'Lễ hội' },
  { id: 'season', name: 'Mùa' },
  { id: 'cute', name: 'Dễ thương' },
  { id: 'basic', name: 'Cơ bản' },
];

/** Ready-made looks: one tap picks the background, pattern and accent together. */
export const PRESETS: (ThemeChoice & { id: string; name: string; group: PatternGroup })[] = [
  {
    id: 'piccap',
    name: 'PicCap',
    group: 'basic',
    background: '#0B0B0F',
    accent: '#FF5C7A',
    pattern: 'none',
  },
  {
    id: 'night-sky',
    name: 'Bầu trời sao',
    group: 'basic',
    background: '#0A0F24',
    accent: '#4CC3FF',
    pattern: 'stars',
  },
  {
    id: 'aurora',
    name: 'Cực quang',
    group: 'basic',
    background: '#110B1E',
    accent: '#A66BFF',
    pattern: 'aurora',
  },
  {
    id: 'jade-glow',
    name: 'Ánh ngọc',
    group: 'basic',
    background: '#061716',
    accent: '#2BD4C4',
    pattern: 'glow',
  },
  {
    id: 'sunset',
    name: 'Hoàng hôn',
    group: 'basic',
    background: '#170910',
    accent: '#FF7F66',
    pattern: 'waves',
  },
  {
    id: 'polka',
    name: 'Chấm bi hồng',
    group: 'basic',
    background: '#1A0B16',
    accent: '#FF6FB5',
    pattern: 'dots',
  },
  {
    id: 'tet',
    name: 'Tết đoàn viên',
    group: 'holiday',
    background: '#1E0707',
    accent: '#FF4D4D',
    pattern: 'tet',
  },
  {
    id: 'apricot',
    name: 'Mai vàng',
    group: 'holiday',
    background: '#1A0D08',
    accent: '#E89B0C',
    pattern: 'apricot',
  },
  {
    id: 'valentine',
    name: 'Valentine',
    group: 'holiday',
    background: '#1A0B16',
    accent: '#FF6FB5',
    pattern: 'valentine',
  },
  {
    id: 'mid-autumn',
    name: 'Trung thu',
    group: 'holiday',
    background: '#0A0F24',
    accent: '#FF8A3D',
    pattern: 'mid-autumn',
  },
  {
    id: 'halloween',
    name: 'Halloween',
    group: 'holiday',
    background: '#160C24',
    accent: '#FF8A3D',
    pattern: 'halloween',
  },
  {
    id: 'christmas',
    name: 'Giáng sinh',
    group: 'holiday',
    background: '#08150F',
    accent: '#FF4D4D',
    pattern: 'christmas',
  },
  {
    id: 'birthday',
    name: 'Sinh nhật',
    group: 'holiday',
    background: '#110B1E',
    accent: '#E89B0C',
    pattern: 'party',
  },
  {
    id: 'sakura',
    name: 'Xuân anh đào',
    group: 'season',
    background: '#1A0B16',
    accent: '#FF5C7A',
    pattern: 'sakura',
  },
  {
    id: 'summer',
    name: 'Hè biển xanh',
    group: 'season',
    background: '#081320',
    accent: '#2BD4C4',
    pattern: 'summer',
  },
  {
    id: 'autumn',
    name: 'Thu lá vàng',
    group: 'season',
    background: '#16110B',
    accent: '#E89B0C',
    pattern: 'autumn',
  },
  {
    id: 'winter',
    name: 'Đông tuyết',
    group: 'season',
    background: '#141821',
    accent: '#4CC3FF',
    pattern: 'snow',
  },
  {
    id: 'forest',
    name: 'Rừng xanh',
    group: 'season',
    background: '#08150F',
    accent: '#2ED67A',
    pattern: 'forest',
  },
  {
    id: 'kitty',
    name: 'Mèo con',
    group: 'cute',
    background: '#1A0B16',
    accent: '#FF6FB5',
    pattern: 'cats',
  },
  {
    id: 'strawberry',
    name: 'Dâu & gấu',
    group: 'cute',
    background: '#170910',
    accent: '#FF5C7A',
    pattern: 'strawberry',
  },
  {
    id: 'candy',
    name: 'Kẹo ngọt',
    group: 'cute',
    background: '#160C24',
    accent: '#FF6FB5',
    pattern: 'candy',
  },
  {
    id: 'clouds',
    name: 'Mây kawaii',
    group: 'cute',
    background: '#0A0F24',
    accent: '#8E7CFF',
    pattern: 'clouds',
  },
  {
    id: 'space',
    name: 'Vũ trụ',
    group: 'cute',
    background: '#000000',
    accent: '#8E7CFF',
    pattern: 'space',
  },
  {
    id: 'music',
    name: 'Âm nhạc',
    group: 'cute',
    background: '#110B1E',
    accent: '#FF5C7A',
    pattern: 'music',
  },
];

export const DEFAULT_THEME: ThemeChoice = {
  background: '#0B0B0F',
  accent: '#FF5C7A',
  pattern: 'none',
};

const hex = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** `a` moved toward `b` by `t` (0–1). */
export const mix = (a: string, b: string, t: number) => {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};

export const withAlpha = (c: string, alpha: number) => {
  const [r, g, b] = hex(c);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** Is this colour light (so white text on it would be hard to read)? */
export const isLight = (c: string) => {
  const [r, g, b] = hex(c);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
};

/** Accepts only choices from the lists above (anything else falls back to the default). */
export function cleanTheme(raw: unknown): ThemeChoice {
  const t = (raw ?? {}) as Partial<ThemeChoice>;
  return {
    background: BACKGROUNDS.some((b) => b.id === t.background)
      ? t.background!
      : DEFAULT_THEME.background,
    accent: ACCENTS.some((a) => a.id === t.accent) ? t.accent! : DEFAULT_THEME.accent,
    pattern: PATTERNS.some((p) => p.id === t.pattern) ? t.pattern! : DEFAULT_THEME.pattern,
  };
}
