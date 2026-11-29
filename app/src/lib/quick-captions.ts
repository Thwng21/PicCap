import * as Location from 'expo-location';

import { api } from './api';
import { dayKey } from './dates';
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
