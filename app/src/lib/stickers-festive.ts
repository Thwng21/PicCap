/**
 * Holiday stickers (Christmas, Tết, Halloween, Mid-Autumn, lion dance), used on their
 * own and as decorations on the photobooth's festive borders. Same rules as the other
 * stickers: SVG, no text (Skia has no fonts for SVG text), `aspect` = height / width.
 */
import type { StickerDef } from './stickers';

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

/** Six arms with little branches, as a path. */
const snowArm = (a: number) =>
  `<g transform="rotate(${a} 50 50)"><path d="M50 50 L50 8 M50 20 L41 12 M50 20 L59 12 M50 32 L43 26 M50 32 L57 26" /></g>`;

/** A five-petal blossom centred at (x, y). */
const blossom = (x: number, y: number, r: number, petal: string, heart: string) =>
  `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<ellipse cx="0" cy="${-r * 0.62}" rx="${r * 0.5}" ry="${r * 0.62}" fill="${petal}" transform="rotate(${a})"/>`,
    )
    .join('')}<circle r="${r * 0.3}" fill="${heart}"/>${[0, 60, 120, 180, 240, 300]
    .map(
      (a) =>
        `<line x1="0" y1="0" x2="0" y2="${-r * 0.48}" stroke="#d97706" stroke-width="${r * 0.08}" transform="rotate(${a})"/>`,
    )
    .join('')}</g>`;

/** A five-pointed star path centred at (cx, cy). */
const starPath = (cx: number, cy: number, outer: number, inner: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
};

export const FESTIVE_STICKERS: StickerDef[] = [
  // ── Giáng sinh ──────────────────────────────────────────────────────────
  {
    id: 'xmas-tree',
    name: 'Cây thông',
    aspect: 1.2,
    scale: 0.3,
    y: 0.5,
    svg: svg(
      100,
      120,
      `<rect x="43" y="98" width="14" height="18" rx="2" fill="#8b5a2b"/>
       <path d="M50 14 L82 54 L66 54 L90 84 L70 84 L96 104 L4 104 L30 84 L10 84 L34 54 L18 54 Z" fill="#2f9e44" stroke="#1b6e2f" stroke-width="3" stroke-linejoin="round"/>
       <path d="M30 62 Q50 72 70 60 M22 90 Q50 100 80 88" stroke="#ffd43b" stroke-width="3" fill="none" stroke-linecap="round"/>
       <circle cx="40" cy="48" r="4.5" fill="#e03131"/><circle cx="62" cy="70" r="4.5" fill="#4dabf7"/>
       <circle cx="34" cy="78" r="4.5" fill="#ffd43b"/><circle cx="70" cy="94" r="4.5" fill="#e03131"/>
       <circle cx="48" cy="92" r="4.5" fill="#be4bdb"/>
       <path d="${starPath(50, 13, 12, 5)}" fill="#ffd43b" stroke="#f08c00" stroke-width="2" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'santa-hat',
    name: 'Mũ Noel',
    aspect: 0.77,
    scale: 0.4,
    y: 0.16,
    svg: svg(
      104,
      80,
      `<path d="M14 62 Q22 18 58 10 Q84 6 90 34 Q80 24 70 28 Q78 46 82 62 Z" fill="#e03131" stroke="#b02525" stroke-width="2.5" stroke-linejoin="round"/>
       <path d="M24 30 Q46 18 64 22" stroke="#ff6b6b" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.7"/>
       <rect x="6" y="58" width="84" height="18" rx="9" fill="#ffffff" stroke="#dee2e6" stroke-width="2"/>
       <circle cx="91" cy="36" r="9" fill="#ffffff" stroke="#dee2e6" stroke-width="2"/>`,
    ),
  },
  {
    id: 'gift',
    name: 'Hộp quà',
    aspect: 1,
    scale: 0.26,
    y: 0.5,
    svg: svg(
      100,
      100,
      `<rect x="10" y="40" width="80" height="54" rx="5" fill="#e03131" stroke="#b02525" stroke-width="3"/>
       <rect x="6" y="28" width="88" height="18" rx="4" fill="#ff6b6b" stroke="#b02525" stroke-width="3"/>
       <rect x="43" y="28" width="14" height="66" fill="#ffd43b"/>
       <path d="M50 28 Q30 4 22 16 Q16 28 50 28 Q84 28 78 16 Q70 4 50 28 Z" fill="#ffd43b" stroke="#f08c00" stroke-width="3" stroke-linejoin="round"/>
       <circle cx="50" cy="27" r="5" fill="#f08c00"/>`,
    ),
  },
  {
    id: 'candy-cane',
    name: 'Kẹo gậy',
    aspect: 1.67,
    scale: 0.16,
    y: 0.5,
    svg: svg(
      60,
      100,
      `<path d="M40 92 L40 34 Q40 12 26 12 Q12 12 12 28" stroke="#c92a2a" stroke-width="16" fill="none" stroke-linecap="round"/>
       <path d="M40 92 L40 34 Q40 12 26 12 Q12 12 12 28" stroke="#ffffff" stroke-width="10" fill="none" stroke-linecap="round"/>
       <path d="M40 92 L40 34 Q40 12 26 12 Q12 12 12 28" stroke="#e03131" stroke-width="10" fill="none" stroke-dasharray="7 7"/>`,
    ),
  },
  {
    id: 'snowflake',
    name: 'Bông tuyết',
    aspect: 1,
    scale: 0.2,
    y: 0.3,
    svg: svg(
      100,
      100,
      `<g stroke="#a5d8ff" stroke-width="9" stroke-linecap="round" fill="none">${[
        0, 60, 120, 180, 240, 300,
      ]
        .map(snowArm)
        .join('')}</g>
       <g stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" fill="none">${[
         0, 60, 120, 180, 240, 300,
       ]
         .map(snowArm)
         .join('')}</g>
       <circle cx="50" cy="50" r="6" fill="#ffffff"/>`,
    ),
  },

  // ── Tết ─────────────────────────────────────────────────────────────────
  {
    id: 'banh-chung',
    name: 'Bánh chưng',
    aspect: 1,
    scale: 0.26,
    y: 0.5,
    svg: svg(
      100,
      100,
      `<rect x="8" y="8" width="84" height="84" rx="6" fill="#2b8a3e" stroke="#1b5e20" stroke-width="3"/>
       <rect x="16" y="16" width="68" height="68" rx="3" fill="#40c057" opacity="0.55"/>
       <path d="M16 16 L84 84 M84 16 L16 84" stroke="#69db7c" stroke-width="2" opacity="0.5"/>
       <g stroke="#f3d9a4" stroke-width="5" stroke-linecap="round">
         <path d="M36 6 L36 94"/><path d="M64 6 L64 94"/><path d="M6 36 L94 36"/><path d="M6 64 L94 64"/>
       </g>
       <g stroke="#c9a96e" stroke-width="1.5"><path d="M36 6 L36 94"/><path d="M64 6 L64 94"/><path d="M6 36 L94 36"/><path d="M6 64 L94 64"/></g>`,
    ),
  },
  {
    id: 'banh-tet',
    name: 'Bánh tét',
    aspect: 0.55,
    scale: 0.34,
    y: 0.5,
    svg: svg(
      100,
      55,
      `<rect x="10" y="6" width="74" height="43" rx="10" fill="#2b8a3e" stroke="#1b5e20" stroke-width="3"/>
       <path d="M14 16 Q47 10 80 16" stroke="#69db7c" stroke-width="2" fill="none" opacity="0.6"/>
       <g stroke="#f3d9a4" stroke-width="4"><path d="M28 5 L28 50"/><path d="M46 5 L46 50"/><path d="M64 5 L64 50"/></g>
       <ellipse cx="84" cy="27.5" rx="12" ry="21.5" fill="#f8f9fa" stroke="#1b5e20" stroke-width="3"/>
       <ellipse cx="84" cy="27.5" rx="7" ry="13" fill="#ffd43b"/>
       <ellipse cx="84" cy="27.5" rx="3" ry="6" fill="#a0522d"/>`,
    ),
  },
  {
    id: 'hoa-mai',
    name: 'Hoa mai',
    aspect: 0.7,
    scale: 0.4,
    y: 0.2,
    svg: svg(
      100,
      70,
      `<path d="M4 60 Q30 44 52 40 Q70 36 96 14 M40 42 Q44 26 58 18 M64 34 Q76 44 90 44" stroke="#7f4f24" stroke-width="5" fill="none" stroke-linecap="round"/>
       ${blossom(24, 46, 13, '#ffd43b', '#f08c00')}
       ${blossom(58, 18, 12, '#ffe066', '#f08c00')}
       ${blossom(86, 42, 11, '#ffd43b', '#f08c00')}
       ${blossom(70, 30, 7, '#ffe066', '#f08c00')}
       <circle cx="44" cy="34" r="4" fill="#ffe066"/><circle cx="92" cy="18" r="3.5" fill="#ffe066"/>`,
    ),
  },
  {
    id: 'li-xi',
    name: 'Lì xì',
    aspect: 1.4,
    scale: 0.2,
    y: 0.5,
    svg: svg(
      70,
      98,
      `<rect x="4" y="4" width="62" height="90" rx="6" fill="#e03131" stroke="#a61e1e" stroke-width="3"/>
       <path d="M4 10 Q35 40 66 10" fill="#c92a2a" stroke="#a61e1e" stroke-width="3"/>
       <circle cx="35" cy="56" r="17" fill="#ffd43b" stroke="#f08c00" stroke-width="3"/>
       ${blossom(35, 56, 11, '#e03131', '#ffd43b')}
       <path d="M12 84 L58 84" stroke="#ffd43b" stroke-width="3" stroke-dasharray="4 4"/>`,
    ),
  },
  {
    id: 'phao',
    name: 'Dây pháo',
    aspect: 1.5,
    scale: 0.18,
    y: 0.3,
    svg: svg(
      60,
      90,
      `<path d="M30 2 L30 84" stroke="#7f4f24" stroke-width="3"/>
       ${[14, 30, 46, 62]
         .map(
           (y, i) => `<g transform="rotate(${i % 2 ? 18 : -18} 30 ${y + 6})">
             <rect x="${i % 2 ? 32 : 10}" y="${y}" width="18" height="12" rx="2" fill="#e03131" stroke="#a61e1e" stroke-width="2"/>
             <rect x="${i % 2 ? 32 : 10}" y="${y + 4}" width="18" height="3" fill="#ffd43b"/></g>`,
         )
         .join('')}
       <path d="${starPath(30, 84, 7, 3)}" fill="#ffd43b"/>`,
    ),
  },

  // ── Halloween ───────────────────────────────────────────────────────────
  {
    id: 'pumpkin',
    name: 'Bí ngô',
    aspect: 0.9,
    scale: 0.26,
    y: 0.5,
    svg: svg(
      100,
      90,
      `<path d="M48 18 Q46 6 56 2" stroke="#2b8a3e" stroke-width="6" fill="none" stroke-linecap="round"/>
       <ellipse cx="50" cy="54" rx="46" ry="34" fill="#f76707" stroke="#c2410c" stroke-width="3"/>
       <ellipse cx="50" cy="54" rx="28" ry="34" fill="#fd7e14" stroke="#c2410c" stroke-width="2.5"/>
       <ellipse cx="50" cy="54" rx="10" ry="34" fill="#ff922b" stroke="#c2410c" stroke-width="2"/>
       <path d="M26 44 L36 34 L42 46 Z M74 44 L64 34 L58 46 Z" fill="#212529"/>
       <path d="M26 62 L34 70 L42 62 L50 70 L58 62 L66 70 L74 62 Q50 82 26 62 Z" fill="#212529"/>`,
    ),
  },
  {
    id: 'bat',
    name: 'Con dơi',
    aspect: 0.5,
    scale: 0.26,
    y: 0.2,
    svg: svg(
      100,
      50,
      `<path d="M50 14 Q44 8 42 2 Q48 8 50 8 Q52 8 58 2 Q56 8 50 14 Z" fill="#343a40"/>
       <path d="M50 12 Q30 0 2 10 Q12 16 10 26 Q20 20 26 30 Q32 22 40 30 Q44 20 50 24 Q56 20 60 30 Q68 22 74 30 Q80 20 90 26 Q88 16 98 10 Q70 0 50 12 Z" fill="#343a40"/>
       <ellipse cx="50" cy="20" rx="9" ry="10" fill="#495057"/>
       <circle cx="46.5" cy="18" r="2.4" fill="#ffd43b"/><circle cx="53.5" cy="18" r="2.4" fill="#ffd43b"/>`,
    ),
  },
  {
    id: 'ghost',
    name: 'Con ma',
    aspect: 1.1,
    scale: 0.22,
    y: 0.4,
    svg: svg(
      90,
      100,
      `<path d="M10 90 L10 42 Q10 6 45 6 Q80 6 80 42 L80 90 L70 82 L60 92 L50 82 L40 92 L30 82 L20 92 Z" fill="#ffffff" stroke="#adb5bd" stroke-width="3" stroke-linejoin="round"/>
       <ellipse cx="33" cy="40" rx="6" ry="8" fill="#212529"/><ellipse cx="57" cy="40" rx="6" ry="8" fill="#212529"/>
       <circle cx="35" cy="37" r="2" fill="#fff"/><circle cx="59" cy="37" r="2" fill="#fff"/>
       <ellipse cx="45" cy="58" rx="6" ry="7" fill="#212529"/>
       <ellipse cx="24" cy="52" rx="6" ry="3.5" fill="#ff8fa3" opacity="0.6"/><ellipse cx="66" cy="52" rx="6" ry="3.5" fill="#ff8fa3" opacity="0.6"/>`,
    ),
  },

  // ── Trung thu, lồng đèn ─────────────────────────────────────────────────
  {
    id: 'star-lantern',
    name: 'Đèn ông sao',
    aspect: 1.2,
    scale: 0.26,
    y: 0.4,
    svg: svg(
      100,
      120,
      `<path d="M82 4 Q70 20 62 30" stroke="#8b5a2b" stroke-width="4" fill="none" stroke-linecap="round"/>
       <path d="${starPath(50, 54, 44, 19)}" fill="#e03131" stroke="#a61e1e" stroke-width="3" stroke-linejoin="round"/>
       <path d="${starPath(50, 54, 22, 10)}" fill="#ffd43b" stroke="#f08c00" stroke-width="2" stroke-linejoin="round"/>
       <circle cx="50" cy="56" r="5" fill="#fff3bf"/>
       <path d="M50 96 L50 104" stroke="#ffd43b" stroke-width="3"/>
       <path d="M44 104 L56 104 L54 118 L46 118 Z" fill="#ffd43b" stroke="#f08c00" stroke-width="1.5"/>`,
    ),
  },
  {
    id: 'lantern',
    name: 'Đèn lồng',
    aspect: 1.35,
    scale: 0.2,
    y: 0.2,
    svg: svg(
      80,
      108,
      `<path d="M40 0 L40 12" stroke="#8b5a2b" stroke-width="3"/>
       <rect x="26" y="10" width="28" height="8" rx="2" fill="#f08c00"/>
       <ellipse cx="40" cy="50" rx="36" ry="34" fill="#e03131" stroke="#a61e1e" stroke-width="3"/>
       <ellipse cx="40" cy="50" rx="22" ry="34" fill="none" stroke="#a61e1e" stroke-width="2"/>
       <ellipse cx="40" cy="50" rx="8" ry="34" fill="none" stroke="#a61e1e" stroke-width="2"/>
       <ellipse cx="28" cy="38" rx="6" ry="10" fill="#ff8787" opacity="0.6"/>
       <rect x="26" y="82" width="28" height="8" rx="2" fill="#f08c00"/>
       <path d="M34 90 L34 106 M40 90 L40 108 M46 90 L46 106" stroke="#ffd43b" stroke-width="3" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'moon',
    name: 'Trăng rằm',
    aspect: 1,
    scale: 0.28,
    y: 0.2,
    svg: svg(
      100,
      100,
      `<circle cx="50" cy="50" r="46" fill="#ffe066" opacity="0.35"/>
       <circle cx="50" cy="50" r="38" fill="#ffd43b" stroke="#fab005" stroke-width="2"/>
       <circle cx="38" cy="38" r="7" fill="#fab005" opacity="0.5"/><circle cx="62" cy="58" r="10" fill="#fab005" opacity="0.45"/>
       <circle cx="42" cy="66" r="5" fill="#fab005" opacity="0.5"/>
       <path d="M8 74 Q18 62 30 70 Q38 58 52 68 Q62 62 70 72 Q76 70 80 76 Z" fill="#e7f5ff"/>`,
    ),
  },
  {
    id: 'mooncake',
    name: 'Bánh trung thu',
    aspect: 1,
    scale: 0.24,
    y: 0.5,
    svg: svg(
      100,
      100,
      `${Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return `<circle cx="${(50 + 38 * Math.cos(a)).toFixed(1)}" cy="${(50 + 38 * Math.sin(a)).toFixed(1)}" r="11" fill="#d9480f"/>`;
      }).join('')}
       <circle cx="50" cy="50" r="40" fill="#e8590c" stroke="#a63e0a" stroke-width="2.5"/>
       <circle cx="50" cy="50" r="28" fill="#f08c00" stroke="#a63e0a" stroke-width="2"/>
       ${blossom(50, 50, 15, '#ffa94d', '#a63e0a')}`,
    ),
  },

  // ── Múa lân ─────────────────────────────────────────────────────────────
  {
    id: 'lion-dance',
    name: 'Đầu lân',
    aspect: 0.95,
    scale: 0.32,
    y: 0.5,
    svg: svg(
      100,
      95,
      `<path d="M50 4 L44 18 L56 18 Z" fill="#2b8a3e" stroke="#1b5e20" stroke-width="2"/>
       <ellipse cx="50" cy="54" rx="44" ry="38" fill="#ffffff" stroke="#dee2e6" stroke-width="2"/>
       <ellipse cx="50" cy="52" rx="38" ry="33" fill="#e03131" stroke="#a61e1e" stroke-width="3"/>
       <path d="M16 36 Q50 6 84 36 Q50 26 16 36 Z" fill="#ffd43b" stroke="#f08c00" stroke-width="2"/>
       <circle cx="50" cy="24" r="6" fill="#e7f5ff" stroke="#f08c00" stroke-width="2"/>
       <ellipse cx="34" cy="48" rx="12" ry="11" fill="#ffffff" stroke="#212529" stroke-width="2"/>
       <ellipse cx="66" cy="48" rx="12" ry="11" fill="#ffffff" stroke="#212529" stroke-width="2"/>
       <circle cx="36" cy="49" r="6" fill="#212529"/><circle cx="64" cy="49" r="6" fill="#212529"/>
       <circle cx="38" cy="46" r="2" fill="#fff"/><circle cx="66" cy="46" r="2" fill="#fff"/>
       <path d="M22 38 L30 34 L36 38 M78 38 L70 34 L64 38" stroke="#212529" stroke-width="3" fill="none" stroke-linecap="round"/>
       <ellipse cx="50" cy="64" rx="8" ry="6" fill="#ffd43b" stroke="#f08c00" stroke-width="2"/>
       <path d="M28 72 Q50 90 72 72 Q50 80 28 72 Z" fill="#ffffff" stroke="#a61e1e" stroke-width="2"/>
       <path d="M36 74 L36 79 M44 76 L44 81 M56 76 L56 81 M64 74 L64 79" stroke="#a61e1e" stroke-width="1.5"/>
       <circle cx="20" cy="62" r="5" fill="#ff8787" opacity="0.6"/><circle cx="80" cy="62" r="5" fill="#ff8787" opacity="0.6"/>`,
    ),
  },
];
