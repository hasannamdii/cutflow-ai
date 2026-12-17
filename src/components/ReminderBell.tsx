import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, Calendar, Check, CheckCircle2, FolderKanban, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import { ensureNotificationPermission, isNativeApp } from '../lib/nativePlatform';
import type { ReminderAlertDTO } from '../types';
import { useToast } from './ToastProvider';

interface ReminderBellProps {
  reminders: ReminderAlertDTO[];
  onCompleteTask: (taskId: string) => Promise<void>;
  onDismissReminder: (alert: ReminderAlertDTO) => Promise<void>;
}

const BROWSER_NOTIF_KEY = 'cutflow_browser_notif_enabled';

export function ReminderBell({
  reminders,
  onCompleteTask,
  onDismissReminder,
}: ReminderBellProps) {
  const { lang, isRtl, t } = useLanguage();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const supportsBrowserNotif = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    supportsBrowserNotif ? Notification.permission : 'unsupported'
  );
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState<boolean>(() => {
    try {
      return (
        supportsBrowserNotif &&
        Notification.permission === 'granted' &&
        window.localStorage.getItem(BROWSER_NOTIF_KEY) === 'true'
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const formatWhen = (daysUntil: number) => {
    if (daysUntil < 0) return t.reminders.overdue(Math.abs(daysUntil));
    if (daysUntil === 0) return t.reminders.today;
    if (daysUntil === 1) return t.reminders.tomorrow;
    return t.reminders.inDays(daysUntil);
  };

  // Fire native browser notifications once per active reminder when user has opted in
  useEffect(() => {
    if (!supportsBrowserNotif || !browserAlertsEnabled || permission !== 'granted') return;
    for (const alert of reminders) {
      if (notifiedIdsRef.current.has(alert.id)) continue;
      notifiedIdsRef.current.add(alert.id);
      try {
        const when =
          alert.daysUntil === 0
            ? t.reminders.today
            : alert.daysUntil === 1
              ? t.reminders.tomorrow
              : alert.daysUntil < 0
                ? t.reminders.overdue(Math.abs(alert.daysUntil))
                : t.reminders.inDays(alert.daysUntil);
        new Notification(`CutFlow AI · ${when}`, {
          body: `${alert.title} (${formatLocalizedShortDate(alert.dateKey, lang)})`,
          tag: alert.id,
        });
      } catch {
        // Ignore sandboxed iframe Notification constructor restrictions
      }
    }
  }, [reminders, browserAlertsEnabled, permission, supportsBrowserNotif, lang, t]);

  const handleToggleBrowserNotif = async () => {
    if (!supportsBrowserNotif) return;
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      try {
        window.localStorage.setItem(BROWSER_NOTIF_KEY, 'false');
      } catch {
        // ignore
      }
      return;
    }

    if (Notification.permission === 'granted') {
      setPermission('granted');
      setBrowserAlertsEnabled(true);
      try {
        window.localStorage.setItem(BROWSER_NOTIF_KEY, 'true');
      } catch {
        // ignore
      }
      notify(t.toasts.browserNotifEnabled);
      return;
    }

    if (Notification.permission === 'denied') {
      setPermission('denied');
      notify(t.toasts.browserNotifBlocked, 'info');
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        setBrowserAlertsEnabled(true);
        try {
          window.localStorage.setItem(BROWSER_NOTIF_KEY, 'true');
        } catch {
          // ignore
        }
        notify(t.toasts.browserNotifEnabled);
      } else {
        notify(t.toasts.browserNotifBlocked, 'info');
      }
    } catch {
      notify(t.toasts.browserNotifBlocked, 'info');
    }
  };

  const handleComplete = async (alert: ReminderAlertDTO) => {
    setBusyId(alert.id);
    try {
      await onCompleteTask(alert.sourceId);
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (alert: ReminderAlertDTO) => {
    setBusyId(alert.id);
    try {
      await onDismissReminder(alert);
    } finally {
      setBusyId(null);
    }
  };

  const handleJump = (alert: ReminderAlertDTO) => {
    setOpen(false);
    if (alert.kind === 'DEADLINE' && alert.projectId) {
      navigate(`/projects/${alert.projectId}`);
    } else {
      navigate(`/todos`);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t.reminders.title}
        aria-expanded={open}
        className={`relative inline-flex items-center justify-center h-9 rounded-full cf-glass px-2.5 transition-opacity cursor-pointer ${
          open
            ? 'ring-2 ring-[#6366F1] text-[#818CF8]'
            : reminders.length > 0
              ? 'text-amber-400'
              : 'text-[#818CF8]'
        }`}
      >
        {reminders.length > 0 ? (
          <BellRing className="h-4 w-4" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {reminders.length > 0 && (
          <span className="ms-1.5 font-mono text-[11.5px] font-semibold tabular-nums text-amber-300">
            {toLocalizedDigits(reminders.length, lang)}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-50 w-[320px] sm:w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl cf-glass shadow-2xl overflow-hidden ${
            isRtl ? 'left-0' : 'right-0'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--cf-border)] px-4 py-3">
            <div className="min-w-0">
              <p className="font-display text-[13.5px] font-semibold text-[#F4F5F8]">
                {t.reminders.title}
              </p>
              <p className="text-[11.5px] text-[#8E95AD]">{t.reminders.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t.nav.closeNav}
              className="rounded p-1 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Reminder List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-[#23283B]">
            {reminders.length === 0 ? (
              <div className="px-5 py-9 text-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto mb-2" />
                <p className="text-[13.5px] font-medium text-[#F4F5F8]">
                  {t.reminders.emptyTitle}
                </p>
                <p className="mt-1 text-[12px] text-[#8E95AD]">{t.reminders.emptyDesc}</p>
              </div>
            ) : (
              reminders.map((alert) => {
                const isOverdue = alert.daysUntil < 0;
                const isToday = alert.daysUntil === 0;
                const whenText = formatWhen(alert.daysUntil);
                const dateLabel = formatLocalizedShortDate(alert.dateKey, lang);
                const isBusy = busyId === alert.id;

                return (
                  <div
                    key={alert.id}
                    className="px-4 py-3.5 hover:bg-[#121520]/80 transition-colors space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#F4F5F8] leading-snug">
                          {alert.title}
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#8E95AD] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            className={`font-medium ${
                              isOverdue
                                ? 'text-rose-400'
                                : isToday
                                  ? 'text-amber-300'
                                  : 'text-indigo-300'
                            }`}
                          >
                            {whenText}
                          </span>
                          <span className="text-[#49506B]">·</span>
                          <span className="tabular-nums">{dateLabel}</span>
                          <span className="text-[#49506B]">·</span>
                          <span>
                            {alert.kind === 'TASK'
                              ? t.reminders.leadLabel(alert.reminderDaysBefore)
                              : t.reminders.deadlineKind}
                          </span>
                        </p>
                        {alert.projectTitle && (
                          <p className="mt-0.5 text-[11px] text-[#6B728E] truncate">
                            {alert.projectTitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleJump(alert)}
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#818CF8] hover:text-indigo-300 transition-colors cursor-pointer"
                      >
                        {alert.kind === 'DEADLINE' ? (
                          <>
                            <FolderKanban className="h-3.5 w-3.5" />
                            <span>{t.reminders.viewProject}</span>
                          </>
                        ) : (
                          <>
                            <Calendar className="h-3.5 w-3.5" />
                            <span>{t.reminders.viewDay}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        {alert.kind === 'TASK' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleComplete(alert)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-1 text-[11.5px] font-medium text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Check className="h-3 w-3" />
                            <span>{t.reminders.markDone}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDismiss(alert)}
                          className="rounded border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-2 py-1 text-[11.5px] text-[#8E95AD] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {t.reminders.dismiss}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Notification Opt-in Footer */}
          <div className="border-t border-[#23283B] bg-[#121520] px-4 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[11.5px] text-[#8E95AD]">
              {isNativeApp()
                ? lang === 'fa'
                  ? 'اعلان‌های محلی موبایل فعال‌اند'
                  : 'Native mobile alerts ready'
                : !supportsBrowserNotif
                  ? t.reminders.browserNotifUnsupported
                  : permission === 'denied'
                    ? t.reminders.browserNotifDenied
                    : browserAlertsEnabled
                      ? t.reminders.browserNotifOn
                      : t.reminders.browserNotifOff}
            </span>
            {isNativeApp() ? (
              <button
                type="button"
                onClick={async () => {
                  const granted = await ensureNotificationPermission();
                  notify(
                    granted
                      ? lang === 'fa'
                        ? 'مجوز اعلان‌های موبایل فعال است.'
                        : 'Mobile notification permission granted.'
                      : lang === 'fa'
                        ? 'مجوز اعلان رد شده است؛ از تنظیمات گوشی فعال کنید.'
                        : 'Notification permission denied; enable it in device Settings.',
                    granted ? 'success' : 'error'
                  );
                }}
                className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11.5px] font-medium text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                {lang === 'fa' ? 'بررسی مجوز' : 'Check Permission'}
              </button>
            ) : (
              supportsBrowserNotif && (
                <button
                  type="button"
                  onClick={() => void handleToggleBrowserNotif()}
                  className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    browserAlertsEnabled
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#23283B] bg-[#0D0F17] hover:bg-[#181C2B] text-[#F4F5F8]'
                  }`}
                >
                  {browserAlertsEnabled ? t.reminders.browserNotifOn : t.reminders.browserNotifOff}
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
