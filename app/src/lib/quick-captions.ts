import * as Location from 'expo-location';

import { api } from './api';
import { dayKey } from './dates';
import { canChi, daysUntilTet, toLunar } from './lunar';
import type { CaptionStyle } from './types';

export interface QuickCaption {
  text: string;
  style: CaptionStyle;
}

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "Thứ Bảy, 29/11" */
export function dateCaption(now = new Date()): QuickCaption {
  return {
    text: `${WEEKDAYS[now.getDay()]}, ${now.getDate()}/${now.getMonth() + 1}`,
    style: { kind: 'date', icon: '📅' },
  };
}

/** "23:41", with a clock face for the hour. */
export function timeCaption(now = new Date()): QuickCaption {
  const clocks = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'];
  return {
    text: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    style: { kind: 'time', icon: clocks[now.getHours() % 12] },
  };
}

/** Asks for location (once) and returns where the phone is. */
async function currentPosition() {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error('Cần quyền vị trí: bật trong Cài đặt › PicCap › Vị trí');
  const recent = await Location.getLastKnownPositionAsync({
    maxAge: 2 * 60_000,
    requiredAccuracy: 200,
  });
  const pos =
    recent ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return pos.coords;
}

/**
 * The place you're at, from the phone's own map lookup (Apple Maps on iPhone):
 * a café or shop name when you're at one, otherwise the street, plus the district.
 */
export async function locationCaption(): Promise<QuickCaption> {
  const { latitude, longitude } = await currentPosition();
  const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
  if (!place) throw new Error('Không tìm được tên địa điểm ở đây');
  const area = place.district ?? place.subregion ?? place.city ?? place.region;
  const address = [place.streetNumber, place.street].filter(Boolean).join(' ');
  // `name` is a point of interest ("Highlands Coffee") or just the address again.
  const poi =
    place.name && place.name !== address && place.name !== place.street && !/^\d/.test(place.name)
      ? place.name
      : null;
  const text = [poi ?? (place.street || address), area].filter(Boolean).join(' · ');
  return { text: text.slice(0, 80) || 'Đâu đó', style: { kind: 'location', icon: '📍' } };
}

const WEATHER: [number[], string, string][] = [
  [[0], '☀️', 'Trời quang'],
  [[1, 2], '🌤️', 'Ít mây'],
  [[3], '☁️', 'Nhiều mây'],
  [[45, 48], '🌫️', 'Sương mù'],
  [[51, 53, 55, 56, 57], '🌦️', 'Mưa phùn'],
  [[61, 63, 65, 66, 67, 80, 81, 82], '🌧️', 'Mưa'],
  [[71, 73, 75, 77, 85, 86], '❄️', 'Tuyết'],
  [[95, 96, 99], '⛈️', 'Dông'],
];

/**
 * Temperature and conditions where you are, from Open-Meteo (free, no key). Only a
 * rounded position (about 1 km) leaves the phone.
 */
export async function weatherCaption(): Promise<QuickCaption> {
  const { latitude, longitude } = await currentPosition();
  const params = new URLSearchParams({
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    current: 'temperature_2m,weather_code,is_day',
    timezone: 'auto',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error('Không lấy được thời tiết');
  const data = (await res.json()) as {
    current: { temperature_2m: number; weather_code: number; is_day: number };
  };
  const { temperature_2m: temp, weather_code: code, is_day: day } = data.current;
  let [, icon, label] = WEATHER.find(([codes]) => codes.includes(code)) ?? WEATHER[2];
  if (!day && code <= 1) icon = '🌙';
  return { text: `${Math.round(temp)}°C · ${label}`, style: { kind: 'weather', icon } };
}

/** How many days in a row you've posted, counting today (you're posting now). */
export async function streakCaption(meId: string): Promise<QuickCaption> {
  const today = new Date();
  const since = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 365);
  const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const days = new Set(
    (
      await api.calendar({
        since: since.toISOString(),
        before: until.toISOString(),
        authorId: meId,
      })
    ).map((d) => d.date),
  );
  let streak = 1;
  for (let i = 1; i < 366; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    if (!days.has(dayKey(d))) break;
    streak++;
  }
  return {
    text: streak === 1 ? 'Ngày đầu tiên của chuỗi' : `Chuỗi ${streak} ngày liên tiếp`,
    style: { kind: 'streak', icon: '🔥' },
  };
}

export function colorsCaption(colors: string[]): QuickCaption {
  return { text: 'Bảng màu', style: { kind: 'colors', icon: '🎨', colors } };
}

// ── Special captions ───────────────────────────────────────────────────────
// Worked out on the phone from the date and time: no permission, no network.

const special = (icon: string, text: string): QuickCaption => ({
  text: text.slice(0, 80),
  style: { kind: 'special', icon },
});
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** "Còn 68 ngày nữa là Tết 🧧" */
export function tetCaption(now = new Date()): QuickCaption {
  const days = daysUntilTet(now);
  if (days === 0) return special('🧧', 'Mùng 1 Tết, chúc mừng năm mới!');
  return special('🧧', days === null ? 'Sắp Tết rồi' : `Còn ${days} ngày nữa là Tết`);
}

/** "Mùng 10 tháng 10 âm lịch" */
export function lunarCaption(now = new Date()): QuickCaption {
  const l = toLunar(now);
  const day = l.day <= 10 ? `Mùng ${l.day}` : `Ngày ${l.day}`;
  const month = l.month === 1 ? 'Giêng' : l.month === 12 ? 'Chạp' : String(l.month);
  return special('🏮', `${day} tháng ${month}${l.leap ? ' nhuận' : ''} âm lịch`);
}

/** "Năm Bính Ngọ" with its animal. */
export function zodiacYearCaption(now = new Date()): QuickCaption {
  const { name, animal } = canChi(toLunar(now).year);
  return special(animal, `Năm ${name}`);
}

const PHASES: [number, string, string][] = [
  [1.85, '🌑', 'Trăng non'],
  [5.54, '🌒', 'Trăng lưỡi liềm'],
  [9.23, '🌓', 'Trăng thượng huyền'],
  [12.92, '🌔', 'Trăng sắp tròn'],
  [16.61, '🌕', 'Trăng tròn'],
  [20.3, '🌖', 'Trăng khuyết dần'],
  [23.99, '🌗', 'Trăng hạ huyền'],
  [27.68, '🌘', 'Trăng tàn'],
  [29.54, '🌑', 'Trăng non'],
];

/** Tonight's moon, from the days since a known new moon. */
export function moonCaption(now = new Date()): QuickCaption {
  const synodic = 29.530588853;
  const age =
    (((now.getTime() / 86_400_000 + 2440587.5 - 2451550.1) % synodic) + synodic) % synodic;
  const [, icon, label] = PHASES.find(([end]) => age < end) ?? PHASES[0];
  return special(icon, `${label} đêm nay`);
}

/** Morning, noon, afternoon, evening or late night, in a few moods. */
export function partOfDayCaption(now = new Date()): QuickCaption {
  const h = now.getHours();
  if (h < 4) return special('🌌', pick(['Khuya rồi mà chưa ngủ', '2 giờ sáng và mình vẫn ở đây']));
  if (h < 10) return special('🌅', pick(['Chào buổi sáng!', 'Sáng nay có cà phê chưa?']));
  if (h < 13) return special('🍜', pick(['Trưa nay ăn gì?', 'Giờ nghỉ trưa']));
  if (h < 18) return special('☕', pick(['Chiều chill', 'Buổi chiều lười biếng']));
  if (h < 22) return special('🌆', pick(['Tối nay đi đâu?', 'Hết một ngày rồi']));
  return special('🌙', pick(['Chúc ngủ ngon', 'Đêm muộn rồi']));
}

/** "Còn 3 ngày nữa là cuối tuần" / "Cuối tuần rồi!" */
export function weekendCaption(now = new Date()): QuickCaption {
  const d = now.getDay();
  if (d === 0 || d === 6) return special('🎉', 'Cuối tuần rồi!');
  if (d === 5) return special('🥳', 'Thứ Sáu rồi, sắp cuối tuần!');
  return special('⏳', `Còn ${6 - d} ngày nữa là cuối tuần`);
}

/** "Năm 2026 đã qua 91%" */
export function yearProgressCaption(now = new Date()): QuickCaption {
  const y = now.getFullYear();
  const start = new Date(y, 0, 1).getTime();
  const end = new Date(y + 1, 0, 1).getTime();
  const pct = Math.floor(((now.getTime() - start) / (end - start)) * 100);
  return special('📊', `Năm ${y} đã qua ${pct}%`);
}

const HOLIDAYS: [number, number, string, string][] = [
  [1, 1, '🎆', 'Năm mới'],
  [2, 14, '💝', 'Valentine'],
  [3, 8, '💐', 'Quốc tế Phụ nữ 8/3'],
  [4, 30, '🇻🇳', 'lễ 30/4'],
  [5, 1, '🛠️', 'Quốc tế Lao động 1/5'],
  [6, 1, '🧸', 'Tết Thiếu nhi'],
  [9, 2, '🇻🇳', 'Quốc khánh 2/9'],
  [10, 20, '🌷', 'Phụ nữ Việt Nam 20/10'],
  [10, 31, '🎃', 'Halloween'],
  [11, 20, '📚', 'Nhà giáo Việt Nam 20/11'],
  [12, 24, '🎄', 'Giáng sinh'],
];

/** The next holiday: "Còn 24 ngày nữa là Giáng sinh", or "Hôm nay là …". */
export function holidayCaption(now = new Date()): QuickCaption {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const next = HOLIDAYS.flatMap(([m, d, icon, name]) =>
    [now.getFullYear(), now.getFullYear() + 1].map((y) => ({
      at: new Date(y, m - 1, d).getTime(),
      icon,
      name,
    })),
  )
    .filter((h) => h.at >= today)
    .sort((a, b) => a.at - b.at)[0];
  const days = Math.round((next.at - today) / 86_400_000);
  return special(
    next.icon,
    days === 0 ? `Hôm nay là ${next.name}!` : `Còn ${days} ngày nữa là ${next.name}`,
  );
}

/** The season by the stars: "Mùa Nhân Mã ♐". */
export function starSignCaption(now = new Date()): QuickCaption {
  const signs: [number, string, string][] = [
    [120, '♑', 'Ma Kết'],
    [219, '♒', 'Bảo Bình'],
    [320, '♓', 'Song Ngư'],
    [420, '♈', 'Bạch Dương'],
    [521, '♉', 'Kim Ngưu'],
    [621, '♊', 'Song Tử'],
    [722, '♋', 'Cự Giải'],
    [823, '♌', 'Sư Tử'],
    [923, '♍', 'Xử Nữ'],
    [1023, '♎', 'Thiên Bình'],
    [1122, '♏', 'Bọ Cạp'],
    [1222, '♐', 'Nhân Mã'],
    [1232, '♑', 'Ma Kết'],
  ];
  const md = (now.getMonth() + 1) * 100 + now.getDate();
  const [, icon, name] = signs.find(([end]) => md < end)!;
  return special(icon, `Mùa ${name}`);
}

const MOODS: [string, string][] = [
  ['🍃', 'Mood: chill'],
  ['🥰', 'Hôm nay vui ghê'],
  ['😴', 'Buồn ngủ quá trời'],
  ['🔥', 'Năng lượng 100%'],
  ['🌧️', 'Hơi buồn một chút'],
  ['✨', 'Một ngày thật đẹp'],
  ['🤪', 'Hơi điên nhẹ'],
  ['💪', 'Cố lên nào!'],
  ['🫶', 'Nhớ mọi người'],
  ['🎧', 'Đang nghe nhạc'],
];

/** A random mood; picking it again gives another. */
export function moodCaption(previous?: string): QuickCaption {
  const choices = MOODS.filter(([, t]) => t !== previous);
  const [icon, text] = pick(choices);
  return special(icon, text);
}

/** Voice moments: how long it is, "Tâm sự 0:42". */
export function voiceLengthCaption(durationMs: number): QuickCaption {
  const s = Math.round(durationMs / 1000);
  return special('🎙️', `Tâm sự ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
}
