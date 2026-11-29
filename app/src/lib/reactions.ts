import { useEffect, useState } from 'react';

import { prefs } from './prefs';
import type { Moment } from './types';

/** How many reactions the bar under a moment shows (then the "+" button). */
export const BAR_SIZE = 6;
const RECENT_KEY = 'recent-reactions';
const MAX_RECENT = 12;

/** Words in a caption (Vietnamese, with or without accents, and a little English) → reactions. */
const KEYWORDS: [RegExp, string[]][] = [
  [/bien|beach|sea|ho boi|pool|tam bien/, ['🏖️', '🌊', '☀️', '😎']],
  [
    /an|com|pho|bun|mi|lau|nuong|food|eat|ngon|banh|pizza|ga|tra sua|cafe|ca phe|coffee/,
    ['😋', '🤤', '🍜', '☕️'],
  ],
  [/sinh nhat|birthday|sn|tiec|party|happy/, ['🥳', '🎂', '🎉', '🎁']],
  [/meo|pet|dog|cat|cun|boss|cho con|con cho/, ['🐶', '🐱', '🥰', '🥺']],
  [/yeu|love|crush|hen ho|date|anh yeu|em yeu/, ['🥰', '😍', '💕', '😘']],
  [/hoc|thi|bai tap|study|exam|deadline|lam viec|work|office|van phong/, ['📚', '💪', '😩', '🫡']],
  [/du lich|travel|trip|di choi|phuot|nui|mountain|camping/, ['✈️', '🏔️', '🤩', '📸']],
  [/mua|rain|lanh|cold|ret/, ['🌧️', '🥶', '☔️', '🫶']],
  [/nang|nong|hot|sun/, ['☀️', '🥵', '😎', '🔥']],
  [/gym|tap|chay|run|the thao|sport|da bong|football/, ['💪', '🏋️', '🔥', '👏']],
  [/buon|sad|met|tired|chan/, ['🥺', '🫂', '😢', '❤️‍🩹']],
  [/vui|haha|hihi|funny|lol|cuoi/, ['😂', '🤣', '😆', '😝']],
  [/xinh|dep|outfit|selfie|beautiful|cute|ootd/, ['😍', '🤩', '🔥', '💅']],
  [/nhac|music|concert|hat|sing/, ['🎶', '🎤', '🤘', '🔥']],
  [/tet|noel|christmas|giang sinh|trung thu|halloween/, ['🎉', '🎄', '🧧', '🥳']],
];

const BY_HOUR: [number, string[]][] = [
  [5, ['🌙', '😴', '✨']],
  [11, ['☀️', '☕️', '🌤️']],
  [14, ['😋', '🍱', '😎']],
  [18, ['🌇', '😌', '🧋']],
  [22, ['🌃', '🍻', '✨']],
  [24, ['🌙', '😴', '✨']],
];

const STYLE_EMOJIS: Record<string, string[]> = {
  weather: ['🌤️', '🌈'],
  location: ['📍', '🤩'],
  streak: ['🔥', '💯'],
  colors: ['🎨', '🌈'],
};

/** Reactions everyone understands, to fill whatever is left. */
const CLASSICS = ['😍', '😂', '🔥', '💛', '😮', '👏', '🥰', '🤩'];

const plain = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/**
 * Without the AI's picks: a guess from the caption, the kind of caption and the time
 * the photo was taken, topped up with the classics.
 */
export function guessReactions(m: Pick<Moment, 'caption' | 'captionStyle' | 'createdAt'>) {
  const out: string[] = [];
  const text = m.caption ? plain(m.caption) : '';
  if (text) {
    for (const [re, emojis] of KEYWORDS) {
      if (new RegExp(`(^|\\W)(${re.source})(?=\\W|$)`).test(text)) out.push(...emojis);
      if (out.length >= 4) break;
    }
  }
  if (m.captionStyle && STYLE_EMOJIS[m.captionStyle.kind])
    out.push(...STYLE_EMOJIS[m.captionStyle.kind]);
  if (out.length < 2) {
    const hour = new Date(m.createdAt).getHours();
    out.push(...BY_HOUR.find(([until]) => hour < until)![1].slice(0, 2));
  }
  out.push(...CLASSICS);
  return [...new Set(out)];
}

/**
 * The bar under a moment: the emoji you picked yourself lately first (up to two),
 * then what fits this photo, `BAR_SIZE` in all.
 */
export function reactionBar(m: Moment, recent: string[]) {
  const fitting = m.suggestedEmojis?.length ? m.suggestedEmojis : guessReactions(m);
  return [...new Set([...recent.slice(0, 2), ...fitting, ...CLASSICS])].slice(0, BAR_SIZE);
}

// The recent list is shared by every bar on screen and survives restarts.
let recent: string[] = [];
let loaded = false;
const listeners = new Set<(list: string[]) => void>();

function publish(list: string[]) {
  recent = list;
  for (const l of listeners) l(list);
}

/** Emoji you chose from "+" lately, newest first. */
export function useRecentReactions() {
  const [list, setList] = useState(recent);
  useEffect(() => {
    listeners.add(setList);
    if (!loaded) {
      loaded = true;
      prefs
        .get(RECENT_KEY)
        .then((raw) => {
          const saved = raw ? (JSON.parse(raw) as unknown) : [];
          if (Array.isArray(saved)) publish(saved.filter((x) => typeof x === 'string'));
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(setList);
    };
  }, []);
  return list;
}

export function rememberReaction(emoji: string) {
  const next = [emoji, ...recent.filter((e) => e !== emoji)].slice(0, MAX_RECENT);
  publish(next);
  void prefs.set(RECENT_KEY, JSON.stringify(next)).catch(() => {});
}

/** The "+" picker's emoji, by group. */
export const EMOJI_GROUPS: { title: string; icon: string; emojis: string[] }[] = [
  {
    title: 'Cảm xúc',
    icon: '😀',
    emojis: [
      '😀',
      '😁',
      '😂',
      '🤣',
      '😊',
      '😇',
      '🙂',
      '😉',
      '😍',
      '🥰',
      '😘',
      '😋',
      '😛',
      '😝',
      '🤪',
      '🤩',
      '🥳',
      '😎',
      '🤓',
      '🧐',
      '🤔',
      '🤗',
      '🤭',
      '🫢',
      '😏',
      '😌',
      '😴',
      '🥱',
      '😮',
      '😲',
      '😳',
      '🥺',
      '😢',
      '😭',
      '😤',
      '😡',
      '🤯',
      '😱',
      '🥶',
      '🥵',
      '😬',
      '🫠',
      '🙃',
      '😅',
      '😆',
      '🤤',
      '😷',
      '🤒',
    ],
  },
  {
    title: 'Trái tim & cử chỉ',
    icon: '❤️',
    emojis: [
      '❤️',
      '🧡',
      '💛',
      '💚',
      '💙',
      '💜',
      '🖤',
      '🤍',
      '💕',
      '💖',
      '💘',
      '💝',
      '❤️‍🔥',
      '❤️‍🩹',
      '💯',
      '✨',
      '👏',
      '🙌',
      '👍',
      '👎',
      '👌',
      '🤌',
      '🤞',
      '✌️',
      '🤟',
      '🤘',
      '🫶',
      '🙏',
      '💪',
      '👀',
      '🫡',
      '🫂',
    ],
  },
  {
    title: 'Động vật & thiên nhiên',
    icon: '🐶',
    emojis: [
      '🐶',
      '🐱',
      '🐭',
      '🐹',
      '🐰',
      '🦊',
      '🐻',
      '🐼',
      '🐨',
      '🐯',
      '🦁',
      '🐮',
      '🐷',
      '🐸',
      '🐵',
      '🐔',
      '🐧',
      '🐥',
      '🦄',
      '🐝',
      '🦋',
      '🐢',
      '🐬',
      '🐳',
      '🌸',
      '🌹',
      '🌻',
      '🌷',
      '🍀',
      '🌴',
      '🌵',
      '🍁',
      '☀️',
      '🌤️',
      '🌈',
      '🌧️',
      '⛄️',
      '🌙',
      '⭐️',
      '🌊',
    ],
  },
  {
    title: 'Ăn uống',
    icon: '🍜',
    emojis: [
      '🍜',
      '🍲',
      '🍛',
      '🍣',
      '🍱',
      '🍙',
      '🍚',
      '🥟',
      '🍕',
      '🍔',
      '🍟',
      '🌭',
      '🥪',
      '🌮',
      '🥗',
      '🍝',
      '🍗',
      '🥩',
      '🍤',
      '🍰',
      '🎂',
      '🧁',
      '🍩',
      '🍪',
      '🍫',
      '🍦',
      '🍓',
      '🍉',
      '🥭',
      '🍑',
      '🍍',
      '🥑',
      '☕️',
      '🧋',
      '🍵',
      '🥤',
      '🍺',
      '🍻',
      '🥂',
      '🍷',
    ],
  },
  {
    title: 'Hoạt động & du lịch',
    icon: '🎉',
    emojis: [
      '🎉',
      '🎊',
      '🎁',
      '🎈',
      '🎂',
      '🎄',
      '🧧',
      '🎃',
      '⚽️',
      '🏀',
      '🏸',
      '🏊',
      '🚴',
      '🏋️',
      '🧘',
      '🎮',
      '🎤',
      '🎧',
      '🎶',
      '🎸',
      '📸',
      '🎬',
      '📚',
      '✏️',
      '💼',
      '💻',
      '✈️',
      '🚗',
      '🛵',
      '🚆',
      '🏖️',
      '🏔️',
      '🏕️',
      '🗼',
      '🎡',
      '🌃',
      '🌇',
      '📍',
      '🏠',
      '🛍️',
    ],
  },
];
