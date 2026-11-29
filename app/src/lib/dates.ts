const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD for a local date. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local midnight of a YYYY-MM-DD key. */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The instants a local day starts and ends, for the API. */
export function dayRange(key: string) {
  const start = fromDayKey(key);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  return { since: start.toISOString(), before: end.toISOString() };
}

/** `count` months ending with the month `offset` months before this one, newest first. */
export function monthsBack(offset: number, count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - offset - i, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
}

/** Weeks of a month, Monday first; null pads the days outside it. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const monthTitle = (year: number, month: number) => `Tháng ${month + 1}, ${year}`;

export const longDay = (key: string) =>
  fromDayKey(key).toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
