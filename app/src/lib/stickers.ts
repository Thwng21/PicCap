import { EXTRA_STICKERS } from './stickers-extra';
import { FESTIVE_STICKERS } from './stickers-festive';
import { SEASONAL_STICKERS } from './stickers-seasonal';

/**
 * Stickers as SVG, so the same drawing is used on screen and when it's baked into
 * the photo (Skia renders both). `aspect` is height / width.
 */
export interface StickerDef {
  id: string;
  name: string;
  svg: string;
  aspect: number;
  /** Starting width as a fraction of the frame, and starting centre. */
  scale: number;
  y: number;
  /** More words the sticker search matches, besides the name. */
  tags?: string;
}

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

const BASE_STICKERS: StickerDef[] = [
  {
    id: 'bunny',
    name: 'Tai thỏ',
    aspect: 0.9,
    scale: 0.5,
    y: 0.2,
    svg: svg(
      100,
      90,
      `<g stroke="#2b2b33" stroke-width="2.5">
        <ellipse cx="32" cy="48" rx="13" ry="38" transform="rotate(-14 32 48)" fill="#fff"/>
        <ellipse cx="68" cy="48" rx="13" ry="38" transform="rotate(14 68 48)" fill="#fff"/>
      </g>
      <ellipse cx="32" cy="50" rx="6.5" ry="27" transform="rotate(-14 32 50)" fill="#ffb3c7"/>
      <ellipse cx="68" cy="50" rx="6.5" ry="27" transform="rotate(14 68 50)" fill="#ffb3c7"/>`,
    ),
  },
  {
    id: 'cat-ears',
    name: 'Tai mèo',
    aspect: 0.45,
    scale: 0.55,
    y: 0.18,
    svg: svg(
      100,
      45,
      `<path d="M6 44 L18 2 L42 34 Z" fill="#3a3a44" stroke="#1f1f26" stroke-width="2" stroke-linejoin="round"/>
       <path d="M94 44 L82 2 L58 34 Z" fill="#3a3a44" stroke="#1f1f26" stroke-width="2" stroke-linejoin="round"/>
       <path d="M14 38 L20 14 L34 32 Z" fill="#ff9fb8"/>
       <path d="M86 38 L80 14 L66 32 Z" fill="#ff9fb8"/>`,
    ),
  },
  {
    id: 'whiskers',
    name: 'Râu mèo',
    aspect: 0.4,
    scale: 0.55,
    y: 0.62,
    svg: svg(
      100,
      40,
      `<path d="M44 14 Q50 10 56 14 Q53 21 50 22 Q47 21 44 14 Z" fill="#ff6f91"/>
       <path d="M50 22 Q50 30 42 30 M50 22 Q50 30 58 30" stroke="#2b2b33" stroke-width="2" fill="none" stroke-linecap="round"/>
       <g stroke="#2b2b33" stroke-width="2.2" stroke-linecap="round" fill="none">
         <path d="M38 18 Q20 12 3 10"/><path d="M38 22 Q20 22 2 24"/><path d="M38 26 Q22 30 5 37"/>
         <path d="M62 18 Q80 12 97 10"/><path d="M62 22 Q80 22 98 24"/><path d="M62 26 Q78 30 95 37"/>
       </g>`,
    ),
  },
  {
    id: 'blush',
    name: 'Má hồng',
    aspect: 0.25,
    scale: 0.55,
    y: 0.58,
    svg: svg(
      100,
      25,
      `<ellipse cx="16" cy="12.5" rx="15" ry="10" fill="#ff7a93" opacity="0.55"/>
       <ellipse cx="84" cy="12.5" rx="15" ry="10" fill="#ff7a93" opacity="0.55"/>
       <g stroke="#ff4f75" stroke-width="1.8" stroke-linecap="round" opacity="0.8">
         <path d="M9 9 L13 15"/><path d="M15 8 L19 14"/><path d="M21 9 L25 15"/>
         <path d="M77 9 L81 15"/><path d="M83 8 L87 14"/><path d="M89 9 L93 15"/>
       </g>`,
    ),
  },
  {
    id: 'bear',
    name: 'Tai gấu',
    aspect: 0.4,
    scale: 0.6,
    y: 0.18,
    svg: svg(
      100,
      40,
      `<circle cx="16" cy="20" r="16" fill="#a0673f" stroke="#6e4426" stroke-width="2"/>
       <circle cx="84" cy="20" r="16" fill="#a0673f" stroke="#6e4426" stroke-width="2"/>
       <circle cx="17" cy="21" r="8" fill="#e8b48c"/>
       <circle cx="83" cy="21" r="8" fill="#e8b48c"/>`,
    ),
  },
  {
    id: 'dog',
    name: 'Cún con',
    aspect: 0.6,
    scale: 0.32,
    y: 0.64,
    svg: svg(
      100,
      60,
      `<ellipse cx="50" cy="16" rx="20" ry="13" fill="#2b2b33"/>
       <ellipse cx="44" cy="11" rx="6" ry="3.5" fill="#fff" opacity="0.6"/>
       <path d="M50 28 L50 34" stroke="#2b2b33" stroke-width="3" stroke-linecap="round"/>
       <path d="M36 34 Q50 42 64 34" stroke="#2b2b33" stroke-width="3" fill="none" stroke-linecap="round"/>
       <path d="M42 37 Q42 58 50 58 Q58 58 58 37 Q50 41 42 37 Z" fill="#ff6f91" stroke="#e0456b" stroke-width="2"/>
       <path d="M50 41 L50 52" stroke="#e0456b" stroke-width="2" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'crown',
    name: 'Vương miện',
    aspect: 0.6,
    scale: 0.4,
    y: 0.14,
    svg: svg(
      100,
      60,
      `<path d="M8 54 L4 14 L28 34 L50 4 L72 34 L96 14 L92 54 Z" fill="#ffd34d" stroke="#d9a400" stroke-width="3" stroke-linejoin="round"/>
       <rect x="8" y="48" width="84" height="8" rx="3" fill="#f5b800"/>
       <circle cx="50" cy="32" r="6" fill="#ff5c7a"/><circle cx="28" cy="40" r="4.5" fill="#4fa3ff"/><circle cx="72" cy="40" r="4.5" fill="#4fa3ff"/>
       <circle cx="4" cy="12" r="4" fill="#ffd34d"/><circle cx="50" cy="4" r="4" fill="#ffd34d"/><circle cx="96" cy="12" r="4" fill="#ffd34d"/>`,
    ),
  },
  {
    id: 'bow',
    name: 'Nơ hồng',
    aspect: 0.55,
    scale: 0.32,
    y: 0.14,
    svg: svg(
      100,
      55,
      `<path d="M50 27 L8 4 Q0 27 8 50 Z" fill="#ff7a93" stroke="#e0456b" stroke-width="3" stroke-linejoin="round"/>
       <path d="M50 27 L92 4 Q100 27 92 50 Z" fill="#ff7a93" stroke="#e0456b" stroke-width="3" stroke-linejoin="round"/>
       <path d="M22 16 Q16 27 22 38 M78 16 Q84 27 78 38" stroke="#fff" stroke-width="2.5" fill="none" opacity="0.6" stroke-linecap="round"/>
       <rect x="40" y="16" width="20" height="22" rx="7" fill="#ff5c7a" stroke="#e0456b" stroke-width="3"/>`,
    ),
  },
  {
    id: 'heart-glasses',
    name: 'Kính tim',
    aspect: 0.4,
    scale: 0.55,
    y: 0.42,
    svg: svg(
      100,
      40,
      `<path d="M25 38 C10 28 2 20 2 12 C2 5 8 1 14 1 C19 1 23 4 25 8 C27 4 31 1 36 1 C42 1 48 5 48 12 C48 20 40 28 25 38 Z" fill="#ff3d6e" stroke="#c4123f" stroke-width="2.5"/>
       <path d="M75 38 C60 28 52 20 52 12 C52 5 58 1 64 1 C69 1 73 4 75 8 C77 4 81 1 86 1 C92 1 98 5 98 12 C98 20 90 28 75 38 Z" fill="#ff3d6e" stroke="#c4123f" stroke-width="2.5"/>
       <path d="M46 12 Q50 8 54 12" stroke="#c4123f" stroke-width="3" fill="none"/>
       <ellipse cx="14" cy="10" rx="5" ry="3" fill="#fff" opacity="0.7"/><ellipse cx="64" cy="10" rx="5" ry="3" fill="#fff" opacity="0.7"/>`,
    ),
  },
  {
    id: 'halo',
    name: 'Thiên thần',
    aspect: 0.3,
    scale: 0.45,
    y: 0.08,
    svg: svg(
      100,
      30,
      `<ellipse cx="50" cy="15" rx="44" ry="11" fill="none" stroke="#ffe27a" stroke-width="7"/>
       <ellipse cx="50" cy="15" rx="44" ry="11" fill="none" stroke="#fff6c9" stroke-width="2.5"/>`,
    ),
  },
  {
    id: 'devil',
    name: 'Sừng quỷ',
    aspect: 0.4,
    scale: 0.5,
    y: 0.16,
    svg: svg(
      100,
      40,
      `<path d="M8 40 Q2 14 14 0 Q14 22 30 34 Z" fill="#ff3b3b" stroke="#b80f0f" stroke-width="2.5" stroke-linejoin="round"/>
       <path d="M92 40 Q98 14 86 0 Q86 22 70 34 Z" fill="#ff3b3b" stroke="#b80f0f" stroke-width="2.5" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'sparkles',
    name: 'Lấp lánh',
    aspect: 0.8,
    scale: 0.3,
    y: 0.3,
    svg: svg(
      100,
      80,
      `<path d="M30 4 Q34 30 58 34 Q34 38 30 64 Q26 38 2 34 Q26 30 30 4 Z" fill="#ffe27a" stroke="#f5b800" stroke-width="2"/>
       <path d="M78 40 Q80 54 94 56 Q80 58 78 72 Q76 58 62 56 Q76 54 78 40 Z" fill="#fff" stroke="#ffd34d" stroke-width="2"/>
       <path d="M76 4 Q77 12 85 13 Q77 14 76 22 Q75 14 67 13 Q75 12 76 4 Z" fill="#ff9fb8"/>`,
    ),
  },
  {
    id: 'hearts',
    name: 'Tim bay',
    aspect: 0.9,
    scale: 0.28,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="M30 60 C10 46 2 36 2 24 C2 14 10 8 18 8 C24 8 28 12 30 16 C32 12 36 8 42 8 C50 8 58 14 58 24 C58 36 50 46 30 60 Z" fill="#ff5c7a"/>
       <path d="M76 40 C64 32 58 26 58 18 C58 12 63 8 68 8 C72 8 75 10 76 13 C77 10 80 8 84 8 C89 8 94 12 94 18 C94 26 88 32 76 40 Z" fill="#ff9fb8"/>
       <path d="M66 88 C58 82 54 78 54 72 C54 68 57 66 60 66 C63 66 65 68 66 70 C67 68 69 66 72 66 C75 66 78 68 78 72 C78 78 74 82 66 88 Z" fill="#ff3d6e"/>`,
    ),
  },
  {
    id: 'flowers',
    name: 'Vòng hoa',
    aspect: 0.3,
    scale: 0.65,
    y: 0.14,
    svg: svg(
      100,
      30,
      `<path d="M4 22 Q50 2 96 22" stroke="#6cbf6a" stroke-width="3" fill="none"/>
       ${[10, 28, 50, 72, 90]
         .map((x, i) => {
           const y = i === 2 ? 10 : i % 2 ? 13 : 19;
           const c = ['#ff9fb8', '#ffd34d', '#ff7a93', '#ffd34d', '#ff9fb8'][i];
           return `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288]
             .map((a) => `<circle cx="0" cy="-5" r="4.5" fill="${c}" transform="rotate(${a})"/>`)
             .join('')}<circle r="3" fill="#fff6c9"/></g>`;
         })
         .join('')}`,
    ),
  },
];

/** Everyday stickers first, then the holiday and seasonal ones. */
export const STICKERS: StickerDef[] = [
  ...BASE_STICKERS,
  ...EXTRA_STICKERS,
  ...FESTIVE_STICKERS,
  ...SEASONAL_STICKERS,
];

export const STICKERS_BY_ID = new Map(STICKERS.map((s) => [s.id, s]));
