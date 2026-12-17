import React from 'react';
import { Calendar } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  formatLocalizedFullDate,
  jalaliMonthLength,
  PERSIAN_MONTH_NAMES,
  toGregorian,
  toJalali,
  toLocalizedDigits,
} from '../lib/jalali';

interface LocalizedDateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (nextIsoDate: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function LocalizedDateInput({
  value,
  onChange,
  ariaLabel,
  className = '',
}: LocalizedDateInputProps) {
  const { lang } = useLanguage();

  if (lang !== 'fa') {
    return (
      <input
        type="date"
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`bg-transparent border-0 p-0 font-mono text-[13.5px] text-[#818CF8] focus:outline-none min-h-[36px] ${className}`}
      />
    );
  }

  const parsed = new Date(`${value}T12:00:00`);
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const jalali = toJalali(safeDate);
  const maxDay = jalaliMonthLength(jalali.jy, jalali.jm);
  const years = [jalali.jy - 1, jalali.jy, jalali.jy + 1, jalali.jy + 2];

  const updateJalali = (jy: number, jm: number, jd: number) => {
    const safeMax = jalaliMonthLength(jy, jm);
    const clampedDay = Math.min(jd, safeMax);
    const g = toGregorian(jy, jm, clampedDay);
    const iso = `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`;
    onChange(iso);
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Calendar className="h-3.5 w-3.5 text-[#818CF8] shrink-0" />
        <select
          aria-label={ariaLabel ? `${ariaLabel} روز` : 'روز'}
          value={jalali.jd}
          onChange={(e) => updateJalali(jalali.jy, jalali.jm, Number(e.target.value))}
          className="rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2 py-1.5 text-[12.5px] text-[#F4F5F8] min-h-[36px]"
        >
          {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {toLocalizedDigits(d, 'fa')}
            </option>
          ))}
        </select>

        <select
          aria-label={ariaLabel ? `${ariaLabel} ماه` : 'ماه'}
          value={jalali.jm}
          onChange={(e) => updateJalali(jalali.jy, Number(e.target.value), jalali.jd)}
          className="rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2 py-1.5 text-[12.5px] text-[#F4F5F8] min-h-[36px]"
        >
          {PERSIAN_MONTH_NAMES.map((mName, idx) => (
            <option key={mName} value={idx + 1}>
              {mName}
            </option>
          ))}
        </select>

        <select
          aria-label={ariaLabel ? `${ariaLabel} سال` : 'سال'}
          value={jalali.jy}
          onChange={(e) => updateJalali(Number(e.target.value), jalali.jm, jalali.jd)}
          className="rounded-lg border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2 py-1.5 text-[12.5px] text-[#F4F5F8] min-h-[36px]"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {toLocalizedDigits(y, 'fa')}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[11px] text-[#8E95AD]">{formatLocalizedFullDate(value, 'fa')}</p>
    </div>
  );
}
