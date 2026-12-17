const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(PERSIAN_DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)));
}

function formatLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveRelativeDate(rawMessage: string, todayIso: string): string {
  const normalized = normalizeDigits(rawMessage);
  const base = new Date(`${todayIso}T12:00:00`);
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const lower = normalized.toLowerCase();

  const explicitIso = normalized.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (explicitIso) return explicitIso[1];

  // Persian & English relative keywords
  if (lower.includes('امروز') || lower.includes('today')) {
    return formatLocalIso(safeBase);
  }
  if (lower.includes('پس فردا') || lower.includes('پس‌فردا') || lower.includes('day after tomorrow')) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + 2);
    return formatLocalIso(d);
  }
  if (lower.includes('فردا') || lower.includes('tomorrow')) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + 1);
    return formatLocalIso(d);
  }

  const faInDays = normalized.match(/(\d{1,2})\s*روز\s*(دیگه|دیگر|بعد|آینده)/);
  if (faInDays) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + Number(faInDays[1]));
    return formatLocalIso(d);
  }

  const enInDays = lower.match(/in\s+(\d{1,2})\s+days?/);
  if (enInDays) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + Number(enInDays[1]));
    return formatLocalIso(d);
  }

  // Persian weekdays (0=Sun..6=Sat)
  const faWeekdays: Array<{ names: string[]; dow: number }> = [
    { names: ['یکشنبه', 'یک‌شنبه'], dow: 0 },
    { names: ['دوشنبه'], dow: 1 },
    { names: ['سه‌شنبه', 'سه شنبه'], dow: 2 },
    { names: ['چهارشنبه'], dow: 3 },
    { names: ['پنج‌شنبه', 'پنجشنبه'], dow: 4 },
    { names: ['جمعه'], dow: 5 },
    { names: ['شنبه'], dow: 6 },
  ];
  const isNextWeek = normalized.includes('هفته بعد') || normalized.includes('هفته آینده');
  for (const item of faWeekdays) {
    if (item.names.some((n) => normalized.includes(n))) {
      const currentDow = safeBase.getDay();
      let delta = (item.dow - currentDow + 7) % 7;
      if (delta === 0) delta = 7;
      if (isNextWeek && delta < 7) delta += 7;
      const d = new Date(safeBase);
      d.setDate(d.getDate() + delta);
      return formatLocalIso(d);
    }
  }

  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let idx = 0; idx < weekdays.length; idx++) {
    const dayName = weekdays[idx];
    if (lower.includes(dayName)) {
      const currentDow = safeBase.getDay();
      let delta = (idx - currentDow + 7) % 7;
      if (delta === 0 || lower.includes(`next ${dayName}`)) {
        delta = delta === 0 ? 7 : delta + (delta <= 2 ? 7 : 0);
      }
      const d = new Date(safeBase);
      d.setDate(d.getDate() + delta);
      return formatLocalIso(d);
    }
  }

  const fallback = new Date(safeBase);
  fallback.setDate(fallback.getDate() + 3);
  return formatLocalIso(fallback);
}
