/**
 * Stickers for the year's occasions: New Year, 8/3, spring, Children's Day, summer,
 * graduation, autumn, 20/10, Teachers' Day, birthdays. Same rules as the others: SVG,
 * no text, `aspect` = height / width. They also decorate the seasonal photobooth borders.
 */
import type { StickerDef } from './stickers';

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

/** Five round petals with a notch, like a cherry blossom, centred at (x, y). */
const sakura = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<path d="M0 0 C${-r * 0.55} ${-r * 0.35} ${-r * 0.5} ${-r} ${-r * 0.12} ${-r} L0 ${-r * 0.85} L${r * 0.12} ${-r} C${r * 0.5} ${-r} ${r * 0.55} ${-r * 0.35} 0 0 Z" fill="#ffb3c7" stroke="#ff8fab" stroke-width="${r * 0.06}" transform="rotate(${a})"/>`,
    )
    .join('')}<circle r="${r * 0.22}" fill="#ff6f91"/></g>`;

/** A burst of lines and dots (fireworks), centred at (x, y). */
const burst = (x: number, y: number, r: number, color: string) =>
  `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="${r * 0.09}" stroke-linecap="round">${Array.from(
    { length: 12 },
    (_, i) => {
      const a = (i * Math.PI) / 6;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return `<line x1="${(c * r * 0.3).toFixed(1)}" y1="${(s * r * 0.3).toFixed(1)}" x2="${(c * r * 0.8).toFixed(1)}" y2="${(s * r * 0.8).toFixed(1)}"/><circle cx="${(c * r).toFixed(1)}" cy="${(s * r).toFixed(1)}" r="${r * 0.07}" fill="${color}" stroke="none"/>`;
    },
  ).join('')}</g>`;

export const SEASONAL_STICKERS: StickerDef[] = [
  // ── Sinh nhật ───────────────────────────────────────────────────────────
  {
    id: 'birthday-cake',
    name: 'Bánh kem',
    aspect: 1,
    scale: 0.28,
    y: 0.55,
    svg: svg(
      100,
      100,
      `<rect x="47" y="8" width="6" height="18" rx="2" fill="#4dabf7"/>
       <path d="M50 0 Q56 6 50 10 Q44 6 50 0 Z" fill="#ffd43b"/>
       <rect x="14" y="54" width="72" height="38" rx="6" fill="#ff8fab" stroke="#e64980" stroke-width="3"/>
       <rect x="22" y="26" width="56" height="30" rx="6" fill="#fff0f6" stroke="#e64980" stroke-width="3"/>
       <path d="M22 40 Q29 48 36 40 Q43 48 50 40 Q57 48 64 40 Q71 48 78 40" stroke="#ff8fab" stroke-width="4" fill="none"/>
       <path d="M14 70 Q23 78 32 70 Q41 78 50 70 Q59 78 68 70 Q77 78 86 70" stroke="#fff0f6" stroke-width="4" fill="none"/>
       <circle cx="30" cy="84" r="3" fill="#fff"/><circle cx="50" cy="86" r="3" fill="#ffd43b"/><circle cx="70" cy="84" r="3" fill="#fff"/>
       <rect x="8" y="90" width="84" height="7" rx="3.5" fill="#dee2e6"/>`,
    ),
  },
  {
    id: 'balloons',
    name: 'Bóng bay',
    aspect: 1.3,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      130,
      `<path d="M30 58 Q34 90 50 128 M70 52 Q66 90 50 128 M50 62 Q48 96 50 128" stroke="#868e96" stroke-width="2" fill="none"/>
       <ellipse cx="30" cy="34" rx="22" ry="27" fill="#ff6b6b"/><path d="M27 60 L33 60 L30 66 Z" fill="#ff6b6b"/>
       <ellipse cx="70" cy="30" rx="22" ry="27" fill="#4dabf7"/><path d="M67 56 L73 56 L70 62 Z" fill="#4dabf7"/>
       <ellipse cx="50" cy="44" rx="20" ry="25" fill="#ffd43b"/><path d="M47 68 L53 68 L50 74 Z" fill="#ffd43b"/>
       <ellipse cx="23" cy="24" rx="5" ry="8" fill="#fff" opacity="0.5"/><ellipse cx="63" cy="20" rx="5" ry="8" fill="#fff" opacity="0.5"/>
       <ellipse cx="43" cy="34" rx="4.5" ry="7" fill="#fff" opacity="0.5"/>`,
    ),
  },
  {
    id: 'party-hat',
    name: 'Mũ tiệc',
    aspect: 1.1,
    scale: 0.22,
    y: 0.12,
    svg: svg(
      90,
      100,
      `<path d="M45 10 L82 92 L8 92 Z" fill="#b197fc" stroke="#7048e8" stroke-width="3" stroke-linejoin="round"/>
       <path d="M30 44 L60 44 M22 62 L68 62 M14 80 L76 80" stroke="#ffd43b" stroke-width="5"/>
       <circle cx="34" cy="70" r="3.5" fill="#ff6b6b"/><circle cx="56" cy="52" r="3.5" fill="#63e6be"/>
       <circle cx="45" cy="10" r="9" fill="#ff6b6b"/>
       <rect x="4" y="88" width="82" height="9" rx="4.5" fill="#ffd43b"/>`,
    ),
  },
  {
    id: 'confetti',
    name: 'Pháo giấy',
    aspect: 0.8,
    scale: 0.3,
    y: 0.2,
    svg: svg(
      100,
      80,
      `${[
        [10, 10, '#ff6b6b', 20],
        [30, 30, '#4dabf7', -30],
        [52, 8, '#ffd43b', 45],
        [72, 26, '#63e6be', -15],
        [88, 8, '#b197fc', 30],
        [18, 52, '#ffd43b', -40],
        [44, 60, '#ff8fab', 15],
        [66, 54, '#4dabf7', 60],
        [90, 60, '#ff6b6b', -20],
      ]
        .map(
          ([x, y, c, a]) =>
            `<rect x="${x}" y="${y}" width="10" height="5" rx="1.5" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`,
        )
        .join('')}
       <circle cx="40" cy="18" r="3.5" fill="#ff8fab"/><circle cx="60" cy="40" r="3.5" fill="#ffd43b"/>
       <circle cx="22" cy="72" r="3" fill="#63e6be"/><circle cx="80" cy="44" r="3" fill="#ff6b6b"/>
       <path d="M4 34 Q10 28 16 34 Q22 40 28 34" stroke="#b197fc" stroke-width="2.5" fill="none" stroke-linecap="round"/>
       <path d="M74 72 Q80 66 86 72 Q92 78 98 72" stroke="#4dabf7" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    ),
  },

  // ── Năm mới ─────────────────────────────────────────────────────────────
  {
    id: 'firework',
    name: 'Pháo hoa',
    aspect: 1,
    scale: 0.26,
    y: 0.2,
    svg: svg(
      100,
      100,
      `${burst(38, 40, 34, '#ffd43b')}${burst(74, 66, 22, '#ff6b6b')}${burst(22, 78, 16, '#4dabf7')}
       <circle cx="38" cy="40" r="5" fill="#fff3bf"/>`,
    ),
  },

  // ── 8/3, 20/10 ──────────────────────────────────────────────────────────
  {
    id: 'rose',
    name: 'Hoa hồng',
    aspect: 1.3,
    scale: 0.2,
    y: 0.5,
    svg: svg(
      80,
      104,
      `<path d="M40 50 Q38 80 42 102" stroke="#2f9e44" stroke-width="5" fill="none" stroke-linecap="round"/>
       <path d="M41 74 Q24 64 16 72 Q26 84 41 78 Z" fill="#40c057"/><path d="M41 86 Q58 76 66 84 Q56 94 41 90 Z" fill="#40c057"/>
       <path d="M40 54 Q14 52 12 28 Q20 8 40 10 Q60 8 68 28 Q66 52 40 54 Z" fill="#e03131" stroke="#a61e1e" stroke-width="2.5"/>
       <path d="M40 46 Q22 42 24 26 Q32 16 40 22 Q48 16 56 26 Q58 42 40 46 Z" fill="#fa5252" stroke="#a61e1e" stroke-width="2"/>
       <path d="M40 22 Q30 26 34 34 Q40 40 46 34 Q50 26 40 22 Z" fill="#c92a2a"/>
       <path d="M34 32 Q40 28 44 32" stroke="#ff8787" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'tulip',
    name: 'Hoa tulip',
    aspect: 1.4,
    scale: 0.17,
    y: 0.5,
    svg: svg(
      70,
      98,
      `<path d="M35 46 L35 96" stroke="#2f9e44" stroke-width="5" stroke-linecap="round"/>
       <path d="M35 80 Q14 64 8 44 Q28 52 35 70 Z" fill="#40c057"/><path d="M35 86 Q56 70 62 52 Q42 60 35 78 Z" fill="#51cf66"/>
       <path d="M14 22 Q14 50 35 52 Q56 50 56 22 L46 32 L35 12 L24 32 Z" fill="#f783ac" stroke="#d6336c" stroke-width="2.5" stroke-linejoin="round"/>
       <path d="M24 32 L35 12 L46 32 Q42 46 35 48 Q28 46 24 32 Z" fill="#faa2c1"/>`,
    ),
  },

  // ── Mùa xuân ────────────────────────────────────────────────────────────
  {
    id: 'sakura',
    name: 'Hoa anh đào',
    aspect: 0.7,
    scale: 0.4,
    y: 0.2,
    svg: svg(
      100,
      70,
      `<path d="M2 62 Q30 48 52 42 Q74 36 98 10 M44 44 Q50 28 62 20 M70 34 Q80 46 94 46" stroke="#6f4e37" stroke-width="4.5" fill="none" stroke-linecap="round"/>
       ${sakura(22, 50, 12)}${sakura(60, 20, 11)}${sakura(88, 42, 10)}${sakura(76, 24, 7)}
       <circle cx="40" cy="38" r="4" fill="#ffc9d6"/><circle cx="94" cy="16" r="3.5" fill="#ffc9d6"/>`,
    ),
  },

  // ── Thiếu nhi 1/6 ───────────────────────────────────────────────────────
  {
    id: 'kite',
    name: 'Diều',
    aspect: 1.3,
    scale: 0.2,
    y: 0.2,
    svg: svg(
      80,
      104,
      `<path d="M40 4 L72 40 L40 76 L8 40 Z" fill="#ff6b6b" stroke="#c92a2a" stroke-width="3" stroke-linejoin="round"/>
       <path d="M40 4 L40 76 M8 40 L72 40" stroke="#c92a2a" stroke-width="2"/>
       <path d="M40 4 L72 40 L40 40 Z" fill="#ffd43b"/><path d="M8 40 L40 76 L40 40 Z" fill="#4dabf7"/>
       <path d="M40 76 Q30 86 42 92 Q54 98 44 104" stroke="#868e96" stroke-width="2" fill="none"/>
       <path d="M34 86 L42 88 L36 92 Z" fill="#63e6be"/><path d="M42 96 L50 98 L44 102 Z" fill="#b197fc"/>`,
    ),
  },

  // ── Mùa hè ──────────────────────────────────────────────────────────────
  {
    id: 'sun',
    name: 'Mặt trời',
    aspect: 1,
    scale: 0.24,
    y: 0.15,
    svg: svg(
      100,
      100,
      `<g stroke="#fab005" stroke-width="7" stroke-linecap="round">${Array.from(
        { length: 12 },
        (_, i) => {
          const a = (i * Math.PI) / 6;
          return `<line x1="${(50 + Math.cos(a) * 34).toFixed(1)}" y1="${(50 + Math.sin(a) * 34).toFixed(1)}" x2="${(50 + Math.cos(a) * 46).toFixed(1)}" y2="${(50 + Math.sin(a) * 46).toFixed(1)}"/>`;
        },
      ).join('')}</g>
       <circle cx="50" cy="50" r="27" fill="#ffd43b" stroke="#fab005" stroke-width="3"/>
       <circle cx="41" cy="46" r="3.5" fill="#495057"/><circle cx="59" cy="46" r="3.5" fill="#495057"/>
       <path d="M40 58 Q50 67 60 58" stroke="#495057" stroke-width="3" fill="none" stroke-linecap="round"/>
       <ellipse cx="35" cy="56" rx="4.5" ry="3" fill="#ff8787" opacity="0.6"/><ellipse cx="65" cy="56" rx="4.5" ry="3" fill="#ff8787" opacity="0.6"/>`,
    ),
  },
  {
    id: 'palm',
    name: 'Cây dừa',
    aspect: 1.2,
    scale: 0.26,
    y: 0.5,
    svg: svg(
      100,
      120,
      `<path d="M50 40 Q56 80 46 116" stroke="#a0522d" stroke-width="10" fill="none" stroke-linecap="round"/>
       <path d="M47 60 L57 62 M48 76 L57 78 M48 92 L56 94" stroke="#7f4f24" stroke-width="2"/>
       <path d="M50 40 Q30 18 4 28 Q28 30 50 40 Z" fill="#2f9e44"/><path d="M50 40 Q72 14 98 26 Q72 30 50 40 Z" fill="#37b24d"/>
       <path d="M50 40 Q34 36 16 60 Q40 46 50 40 Z" fill="#40c057"/><path d="M50 40 Q68 38 84 62 Q62 46 50 40 Z" fill="#2f9e44"/>
       <path d="M50 40 Q48 16 60 2 Q58 24 50 40 Z" fill="#51cf66"/>
       <circle cx="45" cy="44" r="6" fill="#8b5a2b"/><circle cx="55" cy="45" r="6" fill="#7f4f24"/>
       <path d="M10 116 Q50 104 90 116 Z" fill="#ffe8a3"/>`,
    ),
  },
  {
    id: 'beach-ball',
    name: 'Bóng biển',
    aspect: 1,
    scale: 0.2,
    y: 0.5,
    svg: svg(
      100,
      100,
      `<circle cx="50" cy="50" r="44" fill="#ffffff" stroke="#adb5bd" stroke-width="2.5"/>
       <path d="M50 6 Q22 30 26 90 A44 44 0 0 1 8 62 Q14 24 50 6 Z" fill="#ff6b6b"/>
       <path d="M50 6 Q78 30 74 90 A44 44 0 0 0 92 62 Q86 24 50 6 Z" fill="#4dabf7"/>
       <path d="M50 6 Q40 50 50 94 Q60 50 50 6 Z" fill="#ffd43b"/>
       <circle cx="50" cy="50" r="44" fill="none" stroke="#adb5bd" stroke-width="2.5"/>
       <ellipse cx="34" cy="26" rx="8" ry="5" fill="#fff" opacity="0.6" transform="rotate(-30 34 26)"/>`,
    ),
  },

  // ── Tốt nghiệp ──────────────────────────────────────────────────────────
  {
    id: 'grad-cap',
    name: 'Mũ tốt nghiệp',
    aspect: 0.75,
    scale: 0.34,
    y: 0.14,
    svg: svg(
      100,
      75,
      `<path d="M24 36 L24 58 Q50 72 76 58 L76 36 Z" fill="#343a40" stroke="#212529" stroke-width="2.5"/>
       <path d="M50 8 L98 30 L50 52 L2 30 Z" fill="#495057" stroke="#212529" stroke-width="2.5" stroke-linejoin="round"/>
       <circle cx="50" cy="30" r="3.5" fill="#ffd43b"/>
       <path d="M50 30 Q74 36 84 38 L84 60" stroke="#ffd43b" stroke-width="2.5" fill="none"/>
       <path d="M80 60 L88 60 L86 72 L82 72 Z" fill="#ffd43b"/>`,
    ),
  },
  {
    id: 'diploma',
    name: 'Bằng tốt nghiệp',
    aspect: 0.6,
    scale: 0.3,
    y: 0.5,
    svg: svg(
      100,
      60,
      `<rect x="14" y="14" width="72" height="32" rx="16" fill="#fff9db" stroke="#e9c46a" stroke-width="2.5"/>
       <ellipse cx="14" cy="30" rx="8" ry="16" fill="#fff3bf" stroke="#e9c46a" stroke-width="2.5"/>
       <ellipse cx="86" cy="30" rx="8" ry="16" fill="#fff3bf" stroke="#e9c46a" stroke-width="2.5"/>
       <rect x="44" y="12" width="12" height="36" fill="#e03131"/>
       <path d="M50 44 L42 58 L50 54 L58 58 Z" fill="#c92a2a"/>
       <circle cx="50" cy="40" r="7" fill="#ffd43b" stroke="#f08c00" stroke-width="2"/>`,
    ),
  },

  // ── Mùa thu ─────────────────────────────────────────────────────────────
  {
    id: 'maple-leaf',
    name: 'Lá phong',
    aspect: 1.05,
    scale: 0.2,
    y: 0.2,
    svg: svg(
      100,
      105,
      `<path d="M50 4 L58 26 L74 18 L70 40 L92 38 L80 54 L96 64 L72 70 L74 86 L56 76 L54 92 L50 104 L46 92 L44 76 L26 86 L28 70 L4 64 L20 54 L8 38 L30 40 L26 18 L42 26 Z" fill="#f76707" stroke="#d9480f" stroke-width="2.5" stroke-linejoin="round"/>
       <path d="M50 92 L50 30 M50 62 L28 46 M50 62 L72 46 M50 76 L34 70 M50 76 L66 70" stroke="#d9480f" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    ),
  },

  // ── Nhà giáo 20/11 ──────────────────────────────────────────────────────
  {
    id: 'book',
    name: 'Quyển sách',
    aspect: 0.75,
    scale: 0.28,
    y: 0.5,
    svg: svg(
      100,
      75,
      `<path d="M50 14 Q30 4 6 10 L6 64 Q30 58 50 68 Z" fill="#ffffff" stroke="#1c7ed6" stroke-width="3" stroke-linejoin="round"/>
       <path d="M50 14 Q70 4 94 10 L94 64 Q70 58 50 68 Z" fill="#ffffff" stroke="#1c7ed6" stroke-width="3" stroke-linejoin="round"/>
       <path d="M14 22 Q30 18 42 24 M14 32 Q30 28 42 34 M14 42 Q30 38 42 44 M58 24 Q70 18 86 22 M58 34 Q70 28 86 32 M58 44 Q70 38 86 42" stroke="#a5d8ff" stroke-width="2.5" fill="none" stroke-linecap="round"/>
       <path d="M4 66 Q30 60 50 72 Q70 60 96 66" stroke="#1c7ed6" stroke-width="4" fill="none" stroke-linecap="round"/>
       <path d="M70 4 L70 26 L75 21 L80 26 L80 4" fill="#e03131"/>`,
    ),
  },
  {
    id: 'pencil',
    name: 'Bút chì',
    aspect: 0.3,
    scale: 0.3,
    y: 0.5,
    svg: svg(
      100,
      30,
      `<rect x="20" y="6" width="62" height="18" fill="#ffd43b" stroke="#f08c00" stroke-width="2"/>
       <path d="M20 12 L82 12 M20 18 L82 18" stroke="#fab005" stroke-width="1.5"/>
       <path d="M20 6 L4 15 L20 24 Z" fill="#f4d9b0" stroke="#c9a96e" stroke-width="2" stroke-linejoin="round"/>
       <path d="M9 12 L4 15 L9 18 Z" fill="#495057"/>
       <rect x="82" y="6" width="8" height="18" fill="#adb5bd"/>
       <rect x="90" y="6" width="8" height="18" rx="3" fill="#ff8fab"/>`,
    ),
  },
];
