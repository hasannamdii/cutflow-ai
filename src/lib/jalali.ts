import type { AppLanguage } from '../types';

export interface JalaliDate {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
}

export const PERSIAN_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
export const PERSIAN_WEEKDAYS_MEDIUM = [
  'شنبه',
  'یک‌شنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
];

export const ENGLISH_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toLocalizedDigits(value: string | number, lang: AppLanguage): string {
  const str = String(value);
  if (lang !== 'fa') return str;
  return str.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/**
 * Pure algorithmic Gregorian <-> Jalali (Jalaali / Shamsi) conversion
 * Based on the standard Kazimierz M. Borkowski / Jalaali calendar algorithm.
 */
function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394,
  2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function toJalali(date: Date): JalaliDate {
  return d2j(g2d(date.getFullYear(), date.getMonth() + 1, date.getDate()));
}

export function toGregorian(jy: number, jm: number, jd: number): Date {
  const { gy, gm, gd } = d2g(j2d(jy, jm, jd));
  return new Date(gy, gm - 1, gd);
}

export function parseDateKey(dateKey: string): Date {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(dateKey);
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  return new Date();
}

/**
 * Returns 42 days (6 rows x 7 columns) for the localized month grid.
 * - `fa`: Jalali month, weeks start on Saturday (JS getDay() === 6 -> offset 0).
 * - `en`: Gregorian month, weeks start on Sunday (JS getDay() === 0 -> offset 0).
 */
export function getLocalizedMonthGridDays(anchor: Date, lang: AppLanguage): Date[] {
  if (lang === 'fa') {
    const j = toJalali(anchor);
    const firstOfJalaliMonth = toGregorian(j.jy, j.jm, 1);
    const satOffset = (firstOfJalaliMonth.getDay() + 1) % 7; // Sat=0, Sun=1, ..., Fri=6
    const gridStart = new Date(
      firstOfJalaliMonth.getFullYear(),
      firstOfJalaliMonth.getMonth(),
      firstOfJalaliMonth.getDate() - satOffset
    );
    const days: Date[] = [];
    for (let i = 0; i < 42; i++) {
      days.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
    }
    return days;
  }

  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = firstOfMonth.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);

  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  }
  return days;
}

export function getLocalizedWeekGridDays(anchor: Date, lang: AppLanguage): Date[] {
  const startOffset = lang === 'fa' ? (anchor.getDay() + 1) % 7 : anchor.getDay();
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - startOffset);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }
  return days;
}

export function stepLocalizedMonth(anchor: Date, direction: -1 | 1, lang: AppLanguage): Date {
  if (lang === 'fa') {
    const j = toJalali(anchor);
    let nextMonth = j.jm + direction;
    let nextYear = j.jy;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    return toGregorian(nextYear, nextMonth, 1);
  }
  return new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
}

export function isSameLocalizedMonth(day: Date, anchor: Date, lang: AppLanguage): boolean {
  if (lang === 'fa') {
    const jd = toJalali(day);
    const ja = toJalali(anchor);
    return jd.jy === ja.jy && jd.jm === ja.jm;
  }
  return day.getFullYear() === anchor.getFullYear() && day.getMonth() === anchor.getMonth();
}

export function getLocalizedDayNumber(day: Date, lang: AppLanguage): string {
  if (lang === 'fa') {
    return toLocalizedDigits(toJalali(day).jd, 'fa');
  }
  return String(day.getDate());
}

export function formatLocalizedMonthYear(anchor: Date, lang: AppLanguage): string {
  if (lang === 'fa') {
    const j = toJalali(anchor);
    const monthName = PERSIAN_MONTH_NAMES[j.jm - 1] ?? '';
    return `${monthName} ${toLocalizedDigits(j.jy, 'fa')}`;
  }
  return anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatLocalizedShortDate(isoOrDate: string | Date, lang: AppLanguage): string {
  const date = typeof isoOrDate === 'string' ? parseDateKey(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return lang === 'fa' ? 'نامشخص' : 'TBD';
  if (lang === 'fa') {
    const j = toJalali(date);
    const monthName = PERSIAN_MONTH_NAMES[j.jm - 1] ?? '';
    return `${toLocalizedDigits(j.jd, 'fa')} ${monthName}`;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatLocalizedFullDate(isoOrDate: string | Date, lang: AppLanguage): string {
  const date = typeof isoOrDate === 'string' ? parseDateKey(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return lang === 'fa' ? 'نامشخص' : 'TBD';
  if (lang === 'fa') {
    const j = toJalali(date);
    const weekday = PERSIAN_WEEKDAYS_MEDIUM[(date.getDay() + 1) % 7] ?? '';
    const monthName = PERSIAN_MONTH_NAMES[j.jm - 1] ?? '';
    return `${weekday}، ${toLocalizedDigits(j.jd, 'fa')} ${monthName} ${toLocalizedDigits(j.jy, 'fa')}`;
  }
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatLocalizedWeekRange(start: Date, end: Date, lang: AppLanguage): string {
  if (lang === 'fa') {
    const js = toJalali(start);
    const je = toJalali(end);
    const sm = PERSIAN_MONTH_NAMES[js.jm - 1] ?? '';
    const em = PERSIAN_MONTH_NAMES[je.jm - 1] ?? '';
    if (js.jm === je.jm) {
      return `${toLocalizedDigits(js.jd, 'fa')} تا ${toLocalizedDigits(je.jd, 'fa')} ${em} ${toLocalizedDigits(je.jy, 'fa')}`;
    }
    return `${toLocalizedDigits(js.jd, 'fa')} ${sm} تا ${toLocalizedDigits(je.jd, 'fa')} ${em} ${toLocalizedDigits(je.jy, 'fa')}`;
  }
  return `${start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })} – ${end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
}
