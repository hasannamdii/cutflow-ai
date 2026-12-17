import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useToast } from './ToastProvider';
import { useLanguage } from '../lib/i18n';
import { toLocalizedDigits } from '../lib/jalali';
import { exportTextFile, isNativeApp, triggerHaptic } from '../lib/nativePlatform';
import type { RevisionItemDTO } from '../types';

interface QcItem {
  id: string;
  fa: string;
  en: string;
}

const DEFAULT_QC_ITEMS: QcItem[] = [
  { id: 'lufs', fa: 'تنظیم صدا روی -14 LUFS بدون پیک', en: 'Audio loudness normalized (-14 LUFS, no clipping)' },
  { id: 'safe', fa: 'چک کردن Safe Zone برای ریلز/تیک‌تاک', en: '9:16 Safe Zones verified (no UI overlap)' },
  { id: 'color', fa: 'یکسان‌سازی رنگ (Rec.709)', en: 'Color balance & Rec.709 export checked' },
  { id: 'black', fa: 'رندر بدون فریم سیاه یا جامپ ناخواسته', en: 'No black frames or stray flash cuts' },
  { id: 'subs', fa: 'هماهنگی کامل زیرنویس و تایپوگرافی', en: 'Subtitles & motion graphics synced' },
  { id: 'clean', fa: 'آماده‌سازی نسخه Clean Feed + بکاپ پروژه', en: 'Clean Feed ready & project file backed up' },
];

interface TimecodedNote {
  timecode: string;
  seconds: number;
  comment: string;
}

function parseTimecodes(text: string): TimecodedNote[] {
  if (!text.trim()) return [];
  const results: TimecodedNote[] = [];
  const lines = text.split(/\r?\n/);
  const tcRegex = /\b(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(tcRegex);
    if (!match) continue;
    const hours = match[1] ? Number(match[1]) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    if (mins > 59 || secs > 59) continue;
    const totalSeconds = hours * 3600 + mins * 60 + secs;
    const formatted = match[1]
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const comment = line.replace(match[0], '').replace(/^[\s\-:–]+/, '').trim() || line;
    results.push({ timecode: formatted, seconds: totalSeconds, comment });
  }
  return results.sort((a, b) => a.seconds - b.seconds);
}

function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface EditorToolkitCardProps {
  projectId: string;
  projectTitle: string;
  trackingCode: string;
  revisionNotes: string;
  revisions?: RevisionItemDTO[];
}

export function EditorToolkitCard({
  projectId,
  projectTitle,
  trackingCode,
  revisionNotes,
  revisions = [],
}: EditorToolkitCardProps) {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const isFa = lang === 'fa';

  const qcStorageKey = `cutflow_qc_${projectId}`;
  const timerStorageKey = `cutflow_timer_${projectId}`;

  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(qcStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [elapsedSec, setElapsedSec] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem(timerStorageKey) ?? 0) || 0;
    } catch {
      return 0;
    }
  });
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        try {
          window.localStorage.setItem(timerStorageKey, String(next));
        } catch {
          // ignore
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, timerStorageKey]);

  const toggleQc = (itemId: string) => {
    void triggerHaptic('light');
    setCheckedIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId];
      try {
        window.localStorage.setItem(qcStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const timecodedMarkers = useMemo(() => {
    const combined = [revisionNotes, ...revisions.map((r) => r.text)].filter(Boolean).join('\n');
    return parseTimecodes(combined);
  }, [revisionNotes, revisions]);

  const exportMarkersCsv = async () => {
    if (timecodedMarkers.length === 0) return;
    const header = 'Marker Name,Description,In,Out,Duration,Marker Type\n';
    const rows = timecodedMarkers
      .map((m, idx) => {
        const safeComment = `"${m.comment.replace(/"/g, '""')}"`;
        const tc = m.timecode.split(':').length === 2 ? `00:${m.timecode}:00` : `${m.timecode}:00`;
        return `"Rev ${idx + 1}",${safeComment},${tc},${tc},00:00:00:00,Comment`;
      })
      .join('\n');
    try {
      await exportTextFile(
        '\uFEFF' + header + rows,
        `${projectTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}_markers.csv`,
        'text/csv;charset=utf-8;'
      );
      notify(isFa ? 'فایل Marker برای Premiere / DaVinci خروجی گرفته شد.' : 'Exported Premiere/Resolve Markers CSV.');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const copyTrackingUrl = async () => {
    const host = window.location.hostname;
    if (isNativeApp() || host === 'localhost' || host === '127.0.0.1') {
      notify(
        isFa
          ? `کد پیگیری: ${trackingCode} — برای لینک عمومی، سرور ابری میزبانی‌شده لازم است.`
          : `Tracking code: ${trackingCode} — host CutFlow on a public domain to share external tracker links.`,
        'info'
      );
      return;
    }
    const url = `${window.location.origin}/track/${trackingCode}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(isFa ? 'لینک پیگیری مشتری کپی شد.' : 'Client tracking link copied.');
    } catch {
      notify(url, 'info');
    }
  };

  return (
    <div className="space-y-4">
      {/* Edit Session Timer + Client Tracking Portal */}
      <div className="rounded-3xl cf-glass p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#818CF8]" />
            <span className="text-[13px] font-semibold text-[#F4F5F8]">
              {isFa ? 'تایمر جلسه تدوین' : 'Edit Session Timer'}
            </span>
          </div>
          <span className="font-mono text-[16px] font-bold text-[#F4F5F8] tabular-nums">
            {toLocalizedDigits(formatDuration(elapsedSec), lang)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] px-3.5 min-h-[36px] text-[12px] font-semibold text-white cursor-pointer"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? (isFa ? 'توقف' : 'Pause') : isFa ? 'شروع' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setElapsedSec(0);
              try {
                window.localStorage.removeItem(timerStorageKey);
              } catch {
                // ignore
              }
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--cf-border)] px-3 min-h-[36px] text-[12px] text-[#8E95AD] hover:text-[#F4F5F8] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isFa ? 'ریست' : 'Reset'}</span>
          </button>

          <button
            type="button"
            onClick={() => void copyTrackingUrl()}
            className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 min-h-[36px] text-[12px] font-medium text-[#818CF8] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{isFa ? 'کپی لینک پیگیری مشتری' : 'Copy Client Tracker'}</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </button>
        </div>
      </div>

      {/* Timecoded Revisions & Premiere/Resolve Export */}
      {timecodedMarkers.length > 0 && (
        <div className="rounded-3xl cf-glass p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13px] font-semibold text-[#F4F5F8]">
              {isFa ? 'اصلاحات تایم‌کددار' : 'Timecoded Revisions'}
            </h4>
            <button
              type="button"
              onClick={() => void exportMarkersCsv()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#6366F1]/15 border border-[#6366F1]/30 px-3 min-h-[32px] text-[11.5px] font-semibold text-[#818CF8] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isFa ? 'خروجی Marker (Premiere CSV)' : 'Export Markers CSV'}</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {timecodedMarkers.map((m, idx) => (
              <div
                key={`${m.timecode}-${idx}`}
                className="flex items-start gap-2.5 rounded-xl bg-[var(--cf-surface-high)] px-3 py-2 text-[12.5px]"
              >
                <span className="font-mono text-[11.5px] font-semibold text-[#818CF8] bg-[#6366F1]/15 px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                  {m.timecode}
                </span>
                <span className="text-[#C5CBDC] leading-snug">{m.comment}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pre-Export QC Checklist */}
      <div className="rounded-3xl cf-glass p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-semibold text-[#F4F5F8]">
            {isFa ? 'چک‌لیست کنترل کیفیت پیش از خروجی (QC)' : 'Pre-Export QC Checklist'}
          </h4>
          <span className="font-mono text-[11.5px] text-[#818CF8] tabular-nums">
            {toLocalizedDigits(`${checkedIds.length}/${DEFAULT_QC_ITEMS.length}`, lang)}
          </span>
        </div>
        <div className="space-y-1.5">
          {DEFAULT_QC_ITEMS.map((item) => {
            const done = checkedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleQc(item.id)}
                className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-start hover:bg-[var(--cf-surface-high)] transition-colors cursor-pointer"
              >
                {done ? (
                  <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <Square className="h-4 w-4 text-[#8E95AD] shrink-0" />
                )}
                <span
                  className={`text-[12.5px] ${
                    done ? 'line-through text-[#8E95AD]' : 'text-[#F4F5F8]'
                  }`}
                >
                  {isFa ? item.fa : item.en}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
