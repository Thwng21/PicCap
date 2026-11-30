/**
 * Fifty more everyday stickers: faces, hearts, little decorations, food and drinks,
 * things to wear, and small animals. Same rules as the others: SVG only (Skia draws them
 * on screen and into the photo), no text, `aspect` = height / width. `tags` are extra
 * words the sticker search matches (Vietnamese, without and with accents).
 */
import type { StickerDef } from './stickers';

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

const INK = '#2b2b33';

type Extra = StickerDef & { tags?: string };

// ── Faces ──────────────────────────────────────────────────────────────────

/** A round yellow face (100×100) with the given features drawn over it. */
const face = (features: string, fill = '#ffd43b') =>
  svg(
    100,
    100,
    `<circle cx="50" cy="50" r="46" fill="${fill}" stroke="#f08c00" stroke-width="3"/>${features}`,
  );
const eyes = `<ellipse cx="35" cy="42" rx="5" ry="7" fill="${INK}"/><ellipse cx="65" cy="42" rx="5" ry="7" fill="${INK}"/>`;
const cheeks = `<ellipse cx="24" cy="60" rx="8" ry="5" fill="#ff8fab" opacity=".7"/><ellipse cx="76" cy="60" rx="8" ry="5" fill="#ff8fab" opacity=".7"/>`;
const heartAt = (x: number, y: number, s: number, fill = '#ff3d6e') =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6 C-6 0 -12 -2 -12 -8 C-12 -12 -9 -15 -6 -15 C-3 -15 -1 -13 0 -11 C1 -13 3 -15 6 -15 C9 -15 12 -12 12 -8 C12 -2 6 0 0 6 Z" fill="${fill}"/>`;

const FACES: Extra[] = [
  {
    id: 'face-smile',
    name: 'Cười tươi',
    tags: 'mat cuoi vui happy smile',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `${eyes}${cheeks}<path d="M30 60 Q50 80 70 60" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'face-wink',
    name: 'Nháy mắt',
    tags: 'nhay mat wink',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<ellipse cx="35" cy="42" rx="5" ry="7" fill="${INK}"/><path d="M58 44 Q65 36 72 44" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>${cheeks}<path d="M32 62 Q50 76 68 60" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'face-love',
    name: 'Mắt tim',
    tags: 'yeu love tim',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `${heartAt(35, 44, 0.9)}${heartAt(65, 44, 0.9)}<path d="M30 62 Q50 82 70 62 Z" fill="${INK}"/><path d="M38 70 Q50 78 62 70 Q50 74 38 70 Z" fill="#ff6b6b"/>`,
    ),
  },
  {
    id: 'face-lol',
    name: 'Cười ra nước mắt',
    tags: 'cuoi chay nuoc mat haha lol',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<path d="M26 42 Q35 34 44 42" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M56 42 Q65 34 74 42" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M28 56 Q50 86 72 56 Z" fill="${INK}"/><path d="M14 44 Q8 58 14 64 Q20 58 14 44 Z" fill="#4dabf7"/><path d="M86 44 Q80 58 86 64 Q92 58 86 44 Z" fill="#4dabf7"/>`,
    ),
  },
  {
    id: 'face-cool',
    name: 'Ngầu',
    tags: 'kinh ram cool ngau',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<path d="M14 36 H86 V42 Q84 56 66 56 Q54 56 52 44 H48 Q46 56 34 56 Q16 56 14 42 Z" fill="${INK}"/><path d="M22 40 L30 40" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/><path d="M36 68 Q52 76 66 64" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'face-wow',
    name: 'Ngạc nhiên',
    tags: 'bat ngo wow ngac nhien',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<circle cx="35" cy="40" r="8" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="35" cy="41" r="4" fill="${INK}"/><circle cx="65" cy="40" r="8" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="65" cy="41" r="4" fill="${INK}"/><ellipse cx="50" cy="68" rx="9" ry="11" fill="${INK}"/>`,
    ),
  },
  {
    id: 'face-sleepy',
    name: 'Buồn ngủ',
    tags: 'ngu sleepy zzz met',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<path d="M26 44 Q35 50 44 44" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M56 44 Q65 50 74 44" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="50" cy="68" rx="7" ry="5" fill="${INK}"/><path d="M70 14 H82 L70 26 H82" stroke="#5c7cfa" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'face-angry',
    name: 'Giận dỗi',
    tags: 'gian tuc angry doi',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<path d="M24 32 L44 40" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M76 32 L56 40" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>${eyes.replace(/cy="42"/g, 'cy="48"')}<path d="M34 72 Q50 60 66 72" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      '#ff8a5c',
    ),
  },
  {
    id: 'face-shy',
    name: 'Ngại ngùng',
    tags: 'ngai thẹn shy blush',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `<path d="M28 44 Q35 38 42 44" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M58 44 Q65 38 72 44" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="26" cy="58" rx="11" ry="7" fill="#ff6b8b" opacity=".8"/><ellipse cx="74" cy="58" rx="11" ry="7" fill="#ff6b8b" opacity=".8"/><path d="M42 66 Q50 72 58 66" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'face-tongue',
    name: 'Lè lưỡi',
    tags: 'le luoi tinh nghich',
    aspect: 1,
    scale: 0.22,
    y: 0.3,
    svg: face(
      `${eyes}<path d="M30 58 Q50 72 70 58" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M42 64 Q42 82 50 82 Q58 82 58 64 Z" fill="#ff6b8b" stroke="${INK}" stroke-width="3"/>`,
    ),
  },
];

// ── Hearts ─────────────────────────────────────────────────────────────────

const HEART =
  'M50 88 C20 66 4 50 4 30 C4 16 15 6 28 6 C38 6 46 12 50 20 C54 12 62 6 72 6 C85 6 96 16 96 30 C96 50 80 66 50 88 Z';

const HEARTS: Extra[] = [
  {
    id: 'heart-big',
    name: 'Tim đỏ',
    tags: 'trai tim love yeu',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="${HEART}" fill="#ff3d6e"/><path d="M24 22 Q18 30 20 40" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`,
    ),
  },
  {
    id: 'heart-outline',
    name: 'Tim viền',
    tags: 'trai tim outline',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="${HEART}" fill="none" stroke="#ff5c7a" stroke-width="7" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'heart-broken',
    name: 'Tim vỡ',
    tags: 'that tinh buon broken',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="M47 86 C18 64 4 50 4 30 C4 16 15 6 28 6 C38 6 44 11 47 18 L40 34 L52 46 L42 62 Z" fill="#ff3d6e"/><path d="M55 86 C82 64 96 50 96 30 C96 16 85 6 72 6 C62 6 56 11 53 18 L46 34 L58 46 L48 62 Z" fill="#ff3d6e" transform="translate(4 2)"/>`,
    ),
  },
  {
    id: 'heart-arrow',
    name: 'Tim mũi tên',
    tags: 'cupid ten tinh yeu',
    aspect: 0.7,
    scale: 0.3,
    y: 0.3,
    svg: svg(
      100,
      70,
      `<path d="M6 60 L94 10" stroke="#a0522d" stroke-width="4" stroke-linecap="round"/><path d="M50 66 C30 52 20 42 20 30 C20 22 26 16 34 16 C40 16 46 20 50 26 C54 20 60 16 66 16 C74 16 80 22 80 30 C80 42 70 52 50 66 Z" fill="#ff5c7a"/><path d="M94 10 L80 12 L86 22 Z" fill="#a0522d"/><path d="M6 60 L4 50 M6 60 L16 62 M12 57 L10 47 M12 57 L22 59" stroke="#ffd43b" stroke-width="3" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'heart-sparkle',
    name: 'Tim lấp lánh',
    tags: 'tim sang long lanh',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="${HEART}" fill="#ff8fab" transform="translate(10 8) scale(.8)"/><path d="M84 4 Q86 14 96 16 Q86 18 84 28 Q82 18 72 16 Q82 14 84 4 Z" fill="#ffd43b"/><path d="M12 56 Q13 62 19 63 Q13 64 12 70 Q11 64 5 63 Q11 62 12 56 Z" fill="#ffd43b"/>`,
    ),
  },
  {
    id: 'heart-balloon',
    name: 'Bóng bay tim',
    tags: 'bong bay balloon tim',
    aspect: 1.6,
    scale: 0.16,
    y: 0.3,
    svg: svg(
      60,
      96,
      `<path d="M30 56 C12 44 2 34 2 20 C2 10 9 3 17 3 C23 3 27 7 30 12 C33 7 37 3 43 3 C51 3 58 10 58 20 C58 34 48 44 30 56 Z" fill="#ff3d6e"/><path d="M30 56 Q24 68 32 78 Q38 86 30 94" stroke="#868e96" stroke-width="2" fill="none"/><path d="M14 14 Q10 20 12 28" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>`,
    ),
  },
];

// ── Little decorations ─────────────────────────────────────────────────────

const star = (cx: number, cy: number, r: number, fill: string) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke-linejoin="round"/>`;
};

const DECO: Extra[] = [
  {
    id: 'stars',
    name: 'Ngôi sao',
    tags: 'sao star',
    aspect: 0.8,
    scale: 0.28,
    y: 0.25,
    svg: svg(
      100,
      80,
      `${star(34, 40, 30, '#ffd43b')}${star(78, 18, 14, '#ffe066')}${star(82, 62, 10, '#fab005')}`,
    ),
  },
  {
    id: 'rainbow',
    name: 'Cầu vồng',
    tags: 'cau vong rainbow',
    aspect: 0.6,
    scale: 0.4,
    y: 0.2,
    svg: svg(
      100,
      60,
      `${['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa']
        .map(
          (c, i) =>
            `<path d="M${8 + i * 5} 56 A${42 - i * 5} ${42 - i * 5} 0 0 1 ${92 - i * 5} 56" stroke="${c}" stroke-width="5.5" fill="none"/>`,
        )
        .join(
          '',
        )}<ellipse cx="12" cy="54" rx="12" ry="7" fill="#fff"/><ellipse cx="88" cy="54" rx="12" ry="7" fill="#fff"/>`,
    ),
  },
  {
    id: 'cloud',
    name: 'Mây',
    tags: 'may cloud troi',
    aspect: 0.6,
    scale: 0.3,
    y: 0.2,
    svg: svg(
      100,
      60,
      `<path d="M22 54 Q4 54 6 40 Q8 28 22 30 Q24 12 44 12 Q60 12 64 26 Q72 18 82 24 Q96 32 90 46 Q96 54 84 54 Z" fill="#fff" stroke="#d0ebff" stroke-width="3"/><circle cx="40" cy="38" r="3" fill="${INK}"/><circle cx="60" cy="38" r="3" fill="${INK}"/><path d="M45 44 Q50 48 55 44" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'sun-face',
    name: 'Ông mặt trời',
    tags: 'mat troi nang sun',
    aspect: 1,
    scale: 0.25,
    y: 0.2,
    svg: svg(
      100,
      100,
      `${Array.from({ length: 12 }, (_, i) => `<path d="M50 4 L55 18 L45 18 Z" fill="#ffa94d" transform="rotate(${i * 30} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="30" fill="#ffd43b"/><path d="M38 46 Q42 42 46 46" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M54 46 Q58 42 62 46" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 56 Q50 66 60 56" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'crescent',
    name: 'Trăng khuyết',
    tags: 'trang dem moon ngu',
    aspect: 1,
    scale: 0.22,
    y: 0.2,
    svg: svg(
      100,
      100,
      `<path d="M62 8 A42 42 0 1 0 92 70 A34 34 0 1 1 62 8 Z" fill="#ffe066"/>${star(80, 22, 8, '#fff3bf')}${star(90, 44, 5, '#fff3bf')}`,
    ),
  },
  {
    id: 'lightning',
    name: 'Tia sét',
    tags: 'set dien flash nang luong',
    aspect: 1.6,
    scale: 0.14,
    y: 0.3,
    svg: svg(
      60,
      96,
      `<path d="M36 2 L6 54 H28 L20 94 L56 36 H34 Z" fill="#ffd43b" stroke="#f08c00" stroke-width="3" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'flame',
    name: 'Ngọn lửa',
    tags: 'lua chay hot fire',
    aspect: 1.3,
    scale: 0.16,
    y: 0.3,
    svg: svg(
      76,
      100,
      `<path d="M38 98 C12 98 2 78 8 58 C12 44 22 38 24 24 C34 32 36 40 36 48 C44 36 44 18 40 2 C62 16 74 40 70 66 C68 86 56 98 38 98 Z" fill="#ff6b00"/><path d="M38 96 C24 96 18 86 22 74 C26 64 32 62 34 52 C42 60 46 66 46 74 C52 70 54 66 54 60 C60 72 58 96 38 96 Z" fill="#ffd43b"/>`,
    ),
  },
  {
    id: 'music-notes',
    name: 'Nốt nhạc',
    tags: 'nhac music hat',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="M30 70 V14 L80 4 V58" stroke="#7048e8" stroke-width="5" fill="none" stroke-linejoin="round"/><path d="M30 14 L80 4 V16 L30 26 Z" fill="#7048e8"/><ellipse cx="22" cy="72" rx="12" ry="9" fill="#9775fa" transform="rotate(-20 22 72)"/><ellipse cx="72" cy="60" rx="12" ry="9" fill="#ff5c7a" transform="rotate(-20 72 60)"/>`,
    ),
  },
  {
    id: 'speech-heart',
    name: 'Bong bóng tim',
    tags: 'tin nhan chat noi',
    aspect: 0.85,
    scale: 0.24,
    y: 0.25,
    svg: svg(
      100,
      85,
      `<path d="M12 6 H88 Q96 6 96 14 V54 Q96 62 88 62 H40 L22 80 L26 62 H12 Q4 62 4 54 V14 Q4 6 12 6 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>${heartAt(50, 38, 1.5)}`,
    ),
  },
  {
    id: 'camera-retro',
    name: 'Máy ảnh',
    tags: 'may anh chup camera',
    aspect: 0.75,
    scale: 0.24,
    y: 0.3,
    svg: svg(
      100,
      75,
      `<rect x="4" y="16" width="92" height="56" rx="10" fill="#ff8fab" stroke="${INK}" stroke-width="3"/><rect x="30" y="6" width="30" height="14" rx="4" fill="#ff5c7a" stroke="${INK}" stroke-width="3"/><circle cx="50" cy="44" r="20" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="50" cy="44" r="12" fill="${INK}"/><circle cx="45" cy="39" r="4" fill="#fff"/><circle cx="82" cy="28" r="4" fill="#ffd43b"/>`,
    ),
  },
];

// ── Food and drinks ────────────────────────────────────────────────────────

const FOOD: Extra[] = [
  {
    id: 'boba',
    name: 'Trà sữa',
    tags: 'tra sua tran chau boba milk tea',
    aspect: 1.5,
    scale: 0.17,
    y: 0.55,
    svg: svg(
      64,
      96,
      `<path d="M38 0 L34 30" stroke="#ff5c7a" stroke-width="6" stroke-linecap="round"/><path d="M6 26 H58 L52 92 Q51 96 46 96 H18 Q13 96 12 92 Z" fill="#e9c7a0" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><rect x="3" y="22" width="58" height="8" rx="4" fill="#fff" stroke="${INK}" stroke-width="3"/>${[
        18, 28, 38, 46, 22, 34, 44,
      ]
        .map((x, i) => `<circle cx="${x}" cy="${i < 4 ? 86 : 78}" r="4.5" fill="#3b2314"/>`)
        .join(
          '',
        )}<path d="M20 52 Q24 48 28 52 M36 52 Q40 48 44 52" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M28 60 Q32 64 36 60" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'coffee',
    name: 'Cà phê',
    tags: 'ca phe coffee sang',
    aspect: 1.05,
    scale: 0.2,
    y: 0.55,
    svg: svg(
      90,
      94,
      `<path d="M30 18 Q24 10 30 2 M46 18 Q40 10 46 2" stroke="#adb5bd" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M8 26 H70 L64 88 Q63 92 58 92 H20 Q15 92 14 88 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M68 38 Q86 38 84 54 Q82 68 64 66" stroke="${INK}" stroke-width="4" fill="none"/><rect x="12" y="44" width="54" height="22" fill="#a0522d"/><path d="M8 26 H70" stroke="${INK}" stroke-width="3"/>${heartAt(39, 58, 0.7, '#fff')}`,
    ),
  },
  {
    id: 'ice-cream',
    name: 'Kem ốc quế',
    tags: 'kem icecream oc que mat',
    aspect: 1.6,
    scale: 0.14,
    y: 0.55,
    svg: svg(
      60,
      96,
      `<path d="M12 44 L30 94 L48 44 Z" fill="#f4b860" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M18 52 L40 72 M26 46 L44 62 M42 52 L22 72" stroke="#c98a2b" stroke-width="2"/><circle cx="30" cy="24" r="16" fill="#ff8fab"/><circle cx="16" cy="40" r="11" fill="#fff3bf"/><circle cx="44" cy="40" r="11" fill="#b2f2bb"/><circle cx="30" cy="6" r="5" fill="#e03131"/>`,
    ),
  },
  {
    id: 'donut',
    name: 'Bánh donut',
    tags: 'banh ngot donut',
    aspect: 1,
    scale: 0.2,
    y: 0.55,
    svg: svg(
      100,
      100,
      `<circle cx="50" cy="50" r="44" fill="#e0a96d"/><path d="M10 48 Q8 20 34 10 Q50 4 66 10 Q92 20 90 48 Q88 60 78 56 Q72 66 62 60 Q52 70 42 60 Q30 66 24 56 Q12 62 10 48 Z" fill="#ff8fab"/><circle cx="50" cy="50" r="14" fill="#fff" stroke="#e0a96d" stroke-width="4"/>${[
        [28, 26, '#4dabf7', 20],
        [70, 24, '#ffd43b', -30],
        [22, 44, '#69db7c', 60],
        [78, 42, '#fff', 10],
        [44, 20, '#9775fa', -60],
        [60, 34, '#fff', 40],
      ]
        .map(
          ([x, y, c, r]) =>
            `<rect x="${x}" y="${y}" width="8" height="3" rx="1.5" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`,
        )
        .join('')}`,
    ),
  },
  {
    id: 'pizza',
    name: 'Pizza',
    tags: 'pizza banh',
    aspect: 1,
    scale: 0.2,
    y: 0.55,
    svg: svg(
      100,
      100,
      `<path d="M50 96 L6 12 Q50 -4 94 12 Z" fill="#ffd43b" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M6 12 Q50 -4 94 12 L88 22 Q50 8 12 22 Z" fill="#e8a44a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="40" cy="38" r="8" fill="#e03131"/><circle cx="62" cy="44" r="7" fill="#e03131"/><circle cx="50" cy="66" r="6" fill="#e03131"/><path d="M30 52 L34 56 M66 26 L70 30" stroke="#2b8a3e" stroke-width="3" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'strawberry',
    name: 'Dâu tây',
    tags: 'dau tay trai cay fruit',
    aspect: 1.1,
    scale: 0.17,
    y: 0.55,
    svg: svg(
      80,
      88,
      `<path d="M40 86 C14 70 4 46 10 30 Q16 18 40 20 Q64 18 70 30 Q76 46 40 86 Z" fill="#fa5252"/><path d="M22 20 L30 4 L40 16 L50 4 L58 20 Q40 28 22 20 Z" fill="#40c057"/>${[
        [26, 38],
        [40, 34],
        [54, 38],
        [32, 52],
        [48, 52],
        [40, 66],
        [22, 50],
        [58, 50],
      ]
        .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.8" ry="3" fill="#ffe066"/>`)
        .join('')}`,
    ),
  },
  {
    id: 'cherries',
    name: 'Anh đào',
    tags: 'cherry trai cay',
    aspect: 1,
    scale: 0.18,
    y: 0.55,
    svg: svg(
      100,
      100,
      `<path d="M30 70 Q40 30 66 6 Q64 40 72 66" stroke="#5c940d" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M66 6 Q82 4 88 16 Q74 20 66 6 Z" fill="#40c057"/><circle cx="28" cy="76" r="20" fill="#e03131"/><circle cx="72" cy="74" r="20" fill="#c92a2a"/><circle cx="22" cy="68" r="5" fill="#fff" opacity=".6"/><circle cx="66" cy="66" r="5" fill="#fff" opacity=".6"/>`,
    ),
  },
  {
    id: 'avocado',
    name: 'Bơ',
    tags: 'qua bo avocado',
    aspect: 1.35,
    scale: 0.16,
    y: 0.55,
    svg: svg(
      70,
      94,
      `<path d="M35 2 C54 2 60 26 64 46 C70 74 56 92 35 92 C14 92 0 74 6 46 C10 26 16 2 35 2 Z" fill="#5c940d"/><path d="M35 10 C50 10 54 30 57 48 C62 70 52 84 35 84 C18 84 8 70 13 48 C16 30 20 10 35 10 Z" fill="#d8f5a2"/><circle cx="35" cy="58" r="14" fill="#a0522d"/><circle cx="30" cy="53" r="4" fill="#fff" opacity=".4"/><circle cx="27" cy="34" r="2.5" fill="${INK}"/><circle cx="43" cy="34" r="2.5" fill="${INK}"/><path d="M31 40 Q35 43 39 40" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'watermelon',
    name: 'Dưa hấu',
    tags: 'dua hau mua he',
    aspect: 0.6,
    scale: 0.28,
    y: 0.55,
    svg: svg(
      100,
      60,
      `<path d="M4 6 H96 A46 46 0 0 1 4 6 Z" fill="#2f9e44"/><path d="M10 6 H90 A40 40 0 0 1 10 6 Z" fill="#fff"/><path d="M14 6 H86 A36 36 0 0 1 14 6 Z" fill="#ff6b6b"/>${[
        [30, 16],
        [50, 24],
        [70, 16],
        [40, 32],
        [60, 32],
      ]
        .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.5" ry="4" fill="${INK}"/>`)
        .join('')}`,
    ),
  },
  {
    id: 'cake-slice',
    name: 'Bánh ngọt',
    tags: 'banh kem cake ngot',
    aspect: 0.9,
    scale: 0.2,
    y: 0.55,
    svg: svg(
      100,
      90,
      `<path d="M6 40 L90 22 V80 H6 Z" fill="#fff3bf" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M6 58 H90 V64 H6 Z" fill="#ff8fab"/><path d="M6 40 L90 22 V32 Q80 40 70 32 Q60 42 50 34 Q40 44 30 36 Q18 46 6 44 Z" fill="#ff8fab"/><circle cx="72" cy="16" r="9" fill="#e03131"/><path d="M72 7 Q76 0 82 2" stroke="#2b8a3e" stroke-width="2.5" fill="none"/>`,
    ),
  },
];

// ── Things to wear ─────────────────────────────────────────────────────────

const WEAR: Extra[] = [
  {
    id: 'sunglasses',
    name: 'Kính râm',
    tags: 'kinh ram mat cool',
    aspect: 0.36,
    scale: 0.5,
    y: 0.4,
    svg: svg(
      100,
      36,
      `<path d="M2 6 H98 V12 H92 Q90 34 70 34 Q54 34 52 16 H48 Q46 34 30 34 Q10 34 8 12 H2 Z" fill="${INK}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 14 L24 14 M58 14 L68 14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`,
    ),
  },
  {
    id: 'round-glasses',
    name: 'Kính tròn',
    tags: 'kinh can mot sach',
    aspect: 0.4,
    scale: 0.48,
    y: 0.4,
    svg: svg(
      100,
      40,
      `<circle cx="26" cy="20" r="16" fill="#d0ebff" fill-opacity=".35" stroke="#a0522d" stroke-width="4"/><circle cx="74" cy="20" r="16" fill="#d0ebff" fill-opacity=".35" stroke="#a0522d" stroke-width="4"/><path d="M42 18 Q50 12 58 18 M10 18 L2 14 M90 18 L98 14" stroke="#a0522d" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'star-glasses',
    name: 'Kính sao',
    tags: 'kinh ngoi sao party',
    aspect: 0.42,
    scale: 0.5,
    y: 0.4,
    svg: svg(
      100,
      42,
      `${star(26, 22, 20, '#ffd43b')}${star(74, 22, 20, '#ffd43b')}<path d="M44 20 Q50 14 56 20" stroke="#f08c00" stroke-width="4" fill="none"/>${star(26, 23, 11, '#fff3bf')}${star(74, 23, 11, '#fff3bf')}`,
    ),
  },
  {
    id: 'kiss',
    name: 'Môi hôn',
    tags: 'moi hon kiss son',
    aspect: 0.6,
    scale: 0.22,
    y: 0.65,
    svg: svg(
      100,
      60,
      `<path d="M4 30 Q20 4 38 10 Q46 14 50 20 Q54 14 62 10 Q80 4 96 30 Q76 58 50 58 Q24 58 4 30 Z" fill="#e03131"/><path d="M8 30 Q30 36 50 30 Q70 36 92 30" stroke="#a51111" stroke-width="3" fill="none"/><path d="M26 18 Q32 14 38 18" stroke="#fff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'mustache',
    name: 'Ria mép',
    tags: 'rau ria mep',
    aspect: 0.35,
    scale: 0.4,
    y: 0.62,
    svg: svg(
      100,
      35,
      `<path d="M50 10 Q60 2 72 6 Q86 10 96 4 Q96 26 76 30 Q60 32 50 20 Q40 32 24 30 Q4 26 4 4 Q14 10 28 6 Q40 2 50 10 Z" fill="#5c3a21" stroke="#f1e3d3" stroke-width="2.5" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'cap',
    name: 'Mũ lưỡi trai',
    tags: 'mu non cap',
    aspect: 0.55,
    scale: 0.5,
    y: 0.15,
    svg: svg(
      100,
      55,
      `<path d="M10 44 Q10 6 50 6 Q84 6 86 40 Z" fill="#4dabf7" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M50 6 V40 M30 10 Q34 26 34 42 M70 10 Q66 26 66 42" stroke="#1c7ed6" stroke-width="2.5" fill="none"/><path d="M8 44 H98 Q98 52 86 52 H8 Z" fill="#1c7ed6" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="6" r="4" fill="#1c7ed6"/>`,
    ),
  },
  {
    id: 'flower-crown',
    name: 'Vương miện hoa',
    tags: 'vong hoa dau hoa crown',
    aspect: 0.32,
    scale: 0.6,
    y: 0.15,
    svg: svg(
      100,
      32,
      `<path d="M2 24 Q50 4 98 24" stroke="#5c940d" stroke-width="3" fill="none"/>${[
        6, 20, 35, 50, 65, 80, 94,
      ]
        .map((x, i) => {
          const y = 24 - Math.sin((x / 100) * Math.PI) * 14;
          const c = ['#ffffff', '#ff8fab', '#ffd43b', '#b197fc', '#ffd43b', '#ff8fab', '#ffffff'][
            i
          ];
          return `<g transform="translate(${x} ${y.toFixed(1)})">${[0, 72, 144, 216, 288]
            .map(
              (a) =>
                `<ellipse cx="0" cy="-4.5" rx="3.5" ry="4.5" fill="${c}" transform="rotate(${a})"/>`,
            )
            .join('')}<circle r="2.5" fill="#f08c00"/></g>`;
        })
        .join('')}`,
    ),
  },
  {
    id: 'headphones',
    name: 'Tai nghe',
    tags: 'tai nghe nhac headphone',
    aspect: 0.85,
    scale: 0.5,
    y: 0.3,
    svg: svg(
      100,
      85,
      `<path d="M12 60 V46 Q12 6 50 6 Q88 6 88 46 V60" stroke="#fff" stroke-width="10" fill="none"/><path d="M12 60 V46 Q12 6 50 6 Q88 6 88 46 V60" stroke="#495057" stroke-width="6" fill="none"/><rect x="2" y="48" width="22" height="34" rx="9" fill="#ff5c7a" stroke="${INK}" stroke-width="3"/><rect x="76" y="48" width="22" height="34" rx="9" fill="#ff5c7a" stroke="${INK}" stroke-width="3"/>`,
    ),
  },
  {
    id: 'tiara',
    name: 'Vương miện nhỏ',
    tags: 'vuong mien cong chua tiara',
    aspect: 0.5,
    scale: 0.32,
    y: 0.14,
    svg: svg(
      100,
      50,
      `<path d="M6 46 L14 14 L32 30 L50 4 L68 30 L86 14 L94 46 Z" fill="#e9d8fd" stroke="#9775fa" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="26" r="6" fill="#ff8fab"/><circle cx="26" cy="36" r="4" fill="#74c0fc"/><circle cx="74" cy="36" r="4" fill="#74c0fc"/><circle cx="50" cy="4" r="4" fill="#ffd43b"/>`,
    ),
  },
];

// ── Small animals ──────────────────────────────────────────────────────────

const ANIMALS: Extra[] = [
  {
    id: 'paws',
    name: 'Dấu chân',
    tags: 'dau chan meo cho paw',
    aspect: 0.9,
    scale: 0.24,
    y: 0.7,
    svg: svg(
      100,
      90,
      [
        [30, 58, -10],
        [72, 30, 15],
      ]
        .map(
          ([x, y, r]) =>
            `<g transform="translate(${x} ${y}) rotate(${r})" fill="#ff8fab"><ellipse cx="0" cy="8" rx="13" ry="11"/><ellipse cx="-14" cy="-8" rx="5" ry="7"/><ellipse cx="-5" cy="-15" rx="5" ry="7"/><ellipse cx="5" cy="-15" rx="5" ry="7"/><ellipse cx="14" cy="-8" rx="5" ry="7"/></g>`,
        )
        .join(''),
    ),
  },
  {
    id: 'kitty-face',
    name: 'Mèo con',
    tags: 'meo cat',
    aspect: 0.9,
    scale: 0.22,
    y: 0.3,
    svg: svg(
      100,
      90,
      `<path d="M10 40 L14 4 L40 22 Q50 20 60 22 L86 4 L90 40 Q96 86 50 86 Q4 86 10 40 Z" fill="#ffd8a8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M18 30 L20 14 L32 24 Z M82 30 L80 14 L68 24 Z" fill="#ff8fab"/><circle cx="36" cy="50" r="5" fill="${INK}"/><circle cx="64" cy="50" r="5" fill="${INK}"/><path d="M46 60 L54 60 L50 65 Z" fill="#ff6b8b"/><path d="M50 65 Q44 72 40 68 M50 65 Q56 72 60 68" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M24 60 L8 58 M24 66 L8 70 M76 60 L92 58 M76 66 L92 70" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'chick',
    name: 'Gà con',
    tags: 'ga con chick',
    aspect: 1,
    scale: 0.2,
    y: 0.5,
    svg: svg(
      100,
      100,
      `<ellipse cx="50" cy="58" rx="40" ry="38" fill="#ffe066" stroke="#fab005" stroke-width="3"/><path d="M44 18 Q48 6 54 16 Q58 8 60 20" stroke="#fab005" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="36" cy="50" r="5" fill="${INK}"/><circle cx="64" cy="50" r="5" fill="${INK}"/><path d="M42 60 L58 60 L50 70 Z" fill="#ff922b"/><ellipse cx="26" cy="64" rx="7" ry="4" fill="#ff8fab" opacity=".7"/><ellipse cx="74" cy="64" rx="7" ry="4" fill="#ff8fab" opacity=".7"/>`,
    ),
  },
  {
    id: 'frog',
    name: 'Ếch xanh',
    tags: 'ech frog',
    aspect: 0.8,
    scale: 0.22,
    y: 0.5,
    svg: svg(
      100,
      80,
      `<ellipse cx="50" cy="52" rx="44" ry="26" fill="#69db7c" stroke="#2b8a3e" stroke-width="3"/><circle cx="28" cy="22" r="16" fill="#69db7c" stroke="#2b8a3e" stroke-width="3"/><circle cx="72" cy="22" r="16" fill="#69db7c" stroke="#2b8a3e" stroke-width="3"/><circle cx="28" cy="22" r="8" fill="#fff"/><circle cx="72" cy="22" r="8" fill="#fff"/><circle cx="30" cy="23" r="4" fill="${INK}"/><circle cx="70" cy="23" r="4" fill="${INK}"/><path d="M30 54 Q50 68 70 54" stroke="#2b8a3e" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="22" cy="52" rx="6" ry="4" fill="#ff8fab" opacity=".7"/><ellipse cx="78" cy="52" rx="6" ry="4" fill="#ff8fab" opacity=".7"/>`,
    ),
  },
  {
    id: 'butterfly',
    name: 'Bướm',
    tags: 'buom butterfly',
    aspect: 0.8,
    scale: 0.24,
    y: 0.25,
    svg: svg(
      100,
      80,
      `<path d="M48 40 Q30 0 8 10 Q0 30 20 40 Q2 54 14 72 Q34 78 48 44 Z" fill="#b197fc" stroke="#7048e8" stroke-width="2.5"/><path d="M52 40 Q70 0 92 10 Q100 30 80 40 Q98 54 86 72 Q66 78 52 44 Z" fill="#b197fc" stroke="#7048e8" stroke-width="2.5"/><circle cx="24" cy="24" r="6" fill="#ffd43b"/><circle cx="76" cy="24" r="6" fill="#ffd43b"/><ellipse cx="50" cy="42" rx="4" ry="22" fill="${INK}"/><path d="M48 22 Q42 8 36 6 M52 22 Q58 8 64 6" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    ),
  },
];

export const EXTRA_STICKERS: Extra[] = [...FACES, ...HEARTS, ...DECO, ...FOOD, ...WEAR, ...ANIMALS];
