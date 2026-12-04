/** Keywords anyone can pick (no need to make them up). */
export const PRESET_KEYWORDS = [
  'Âm nhạc',
  'Game',
  'Phim',
  'Anime',
  'Du lịch',
  'Thể thao',
  'Ẩm thực',
  'Học tập',
  'Công nghệ',
  'Sách',
  'Thú cưng',
  'Nhiếp ảnh',
  'Tiếng Anh',
  'Kpop',
  'Gym',
  'Tâm sự',
] as const;

/** Each person makes up at most this many of their own. */
export const MAX_OWN_KEYWORDS = 2;
/** At most this many in use at once (presets and their own). */
export const MAX_PICKED_KEYWORDS = 7;
export const MAX_KEYWORD_LENGTH = 24;

/** Shown as typed, tidied: spaces collapsed, no leading # (" #DTU " → "DTU"). */
export function cleanKeyword(raw: string) {
  return raw
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^#+\s*/, '');
}

/** A word they may make up: letters (any language), digits, spaces, - _ . & + */
export const isValidKeyword = (k: string) =>
  k.length >= 2 &&
  k.length <= MAX_KEYWORD_LENGTH &&
  /^[\p{L}\p{N}][\p{L}\p{N} \-_.&+]*$/u.test(k);

/**
 * What two keywords are compared by: no case, no accents ("Đà Nẵng" = "da nang"),
 * no spaces ("D T U" = "DTU").
 */
export function keywordKey(k: string) {
  return cleanKeyword(k)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[\s\-_.]/g, '');
}

const PRESET_KEYS = new Map(PRESET_KEYWORDS.map((k) => [keywordKey(k), k]));
export const isPreset = (k: string) => PRESET_KEYS.has(keywordKey(k));
