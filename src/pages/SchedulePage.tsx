import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  ExternalLink,
  Film,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  ENGLISH_WEEKDAYS_SHORT,
  formatLocalizedFullDate,
  formatLocalizedMonthYear,
  formatLocalizedShortDate,
  getLocalizedDayNumber,
  getLocalizedMonthGridDays,
  isSameLocalizedMonth,
  PERSIAN_WEEKDAYS_SHORT,
  stepLocalizedMonth,
  toLocalizedDigits,
} from '../lib/jalali';
import {
  computeConflictWindows,
  dateKeyFromDate,
  daysUntilDateKey,
  formatDateInputValue,
  type DailyTaskDTO,
  type ProjectDTO,
  type TaskPriority,
} from '../types';

interface SchedulePageProps {
  projects: ProjectDTO[];
  tasks: DailyTaskDTO[];
  loading: boolean;
  onUpdateTask: (
    id: string,
    payload: Partial<{ completed: boolean }>
  ) => Promise<DailyTaskDTO>;
  onLoadSample?: () => Promise<void>;
}

type SegmentFilter = 'ALL' | 'LOCKS' | 'TASKS';

export function SchedulePage({
  projects,
  tasks,
  loading,
  onUpdateTask,
  onLoadSample,
}: SchedulePageProps) {
  const { lang, isRtl, t } = useLanguage();
  const isFa = lang === 'fa';
  const todayKey = dateKeyFromDate(new Date());

  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [segment, setSegment] = useState<SegmentFilter>('ALL');
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [loadingSample, setLoadingSample] = useState(false);

  const conflictWindows = useMemo(() => computeConflictWindows(projects, 2), [projects]);

  const dateStrip = useMemo(() => {
    const base = new Date();
    return [-1, 0, 1, 2, 3].map((offset) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
      const key = dateKeyFromDate(d);
      const weekday = d.toLocaleDateString(isFa ? 'fa-IR' : 'en-US', { weekday: 'short' });
      const dayNum = getLocalizedDayNumber(d, lang);
      return { key, weekday: weekday.toUpperCase(), dayNum };
    });
  }, [isFa, lang]);

  const monthDays = useMemo(() => getLocalizedMonthGridDays(anchorDate, lang), [anchorDate, lang]);
  const weekdayHeaders = isFa ? PERSIAN_WEEKDAYS_SHORT : ENGLISH_WEEKDAYS_SHORT;

  const nextHardLock = useMemo(() => {
    return (
      projects
        .filter((p) => p.status !== 'DELIVERED')
        .sort((a, b) => a.deadline.localeCompare(b.deadline))[0] ?? null
    );
  }, [projects]);

  const dayProjects = useMemo(
    () => projects.filter((p) => formatDateInputValue(p.deadline) === selectedDateKey),
    [projects, selectedDateKey]
  );

  const dayTasks = useMemo(
    () => tasks.filter((tk) => tk.dateKey === selectedDateKey),
    [tasks, selectedDateKey]
  );

  const nextLockCountdown = useMemo(() => {
    if (!nextHardLock) return '';
    const days = daysUntilDateKey(formatDateInputValue(nextHardLock.deadline));
    if (days < 0)
      return isFa
        ? `${toLocalizedDigits(Math.abs(days), lang)} روز تأخیر`
        : `${Math.abs(days)}d overdue`;
    if (days === 0) return isFa ? 'امروز' : 'Today';
    if (days === 1) return isFa ? 'فردا' : 'Tomorrow';
    return isFa ? `${toLocalizedDigits(days, lang)} روز مانده` : `in ${days}d`;
  }, [nextHardLock, isFa, lang]);

  const showProjects = segment === 'ALL' || segment === 'LOCKS';
  const showTasks = segment === 'ALL' || segment === 'TASKS';

  const visibleProjects = useMemo(() => {
    if (!showProjects) return [];
    if (segment === 'LOCKS') {
      return dayProjects.filter((p) => p.priority === 'URGENT' || p.priority === 'HIGH');
    }
    return dayProjects;
  }, [dayProjects, showProjects, segment]);

  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  if (!loading && projects.length === 0 && tasks.length === 0) {
    return (
      <div className="rounded-3xl cf-glass p-7 text-center space-y-4 mt-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6366F1]/15 text-[#818CF8]">
          <Sparkles className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-[18px] font-bold text-[#F4F5F8]">
            {isFa ? 'به CutFlow AI خوش آمدید' : 'Welcome to CutFlow AI'}
          </h2>
          <p className="text-[13.5px] text-[#8E95AD] max-w-xs mx-auto leading-relaxed">
            {isFa
              ? 'فضای کاری شما خالی و آماده است. اولین پروژه تدوین خود را بسازید یا یک نمونه آزمایشی ببینید.'
              : 'Your studio workspace is clean and ready. Create your first edit project or load an optional sample.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link
            to="/new-project"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] px-5 min-h-[44px] text-[13.5px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>{isFa ? 'ساخت اولین پروژه' : 'Create First Project'}</span>
          </Link>
          {onLoadSample && (
            <button
              type="button"
              disabled={loadingSample}
              onClick={() => {
                setLoadingSample(true);
                void onLoadSample().finally(() => setLoadingSample(false));
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-5 min-h-[44px] text-[13px] font-semibold text-[#F4F5F8] cursor-pointer"
            >
              <span>
                {loadingSample
                  ? isFa
                    ? 'در حال ساخت...'
                    : 'Loading...'
                  : isFa
                    ? 'دیدن پروژه نمونه'
                    : 'Load Sample Project'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 48h Overload Conflict Warning */}
      {conflictWindows.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#F4F5F8]">
                {isFa
                  ? `هشدار تداخل ۴۸ ساعته (${toLocalizedDigits(conflictWindows[0].count, lang)} پروژه هم‌زمان)`
                  : `48h Overload Warning (${conflictWindows[0].count} overlapping deadlines)`}
              </p>
              <p className="text-[11.5px] text-[#8E95AD] truncate">
                {conflictWindows[0].projectTitles.join(' • ')}
              </p>
            </div>
          </div>
          <Link
            to="/agent?prompt=optimize"
            className="inline-flex items-center gap-1 rounded-full bg-[#6366F1] px-3 min-h-[32px] text-[11.5px] font-semibold text-white cf-on-accent shrink-0"
          >
            <Sparkles className="h-3 w-3" />
            <span>{isFa ? 'بهینه‌سازی AI' : 'Optimize'}</span>
          </Link>
        </div>
      )}

      {/* Date Strip Header + Month Toggle */}
      <div className="flex items-center justify-between px-1">
        <span className="text-[12px] font-semibold text-[#8E95AD]">
          {formatLocalizedMonthYear(anchorDate, lang)}
        </span>
        <button
          type="button"
          onClick={() => setCalendarExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full cf-glass px-3 min-h-[36px] text-[12px] font-semibold text-[#818CF8] cursor-pointer"
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          <span>
            {calendarExpanded
              ? isFa
                ? 'نوار ۵ روزه'
                : '5-Day Strip'
              : isFa
                ? 'تقویم کامل'
                : 'Full Month'}
          </span>
        </button>
      </div>

      {calendarExpanded ? (
        <section
          aria-label={isFa ? 'تقویم ماهانه' : 'Month calendar'}
          className="rounded-2xl cf-glass p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => stepLocalizedMonth(d, -1, lang))}
              aria-label="Previous month"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--cf-surface-high)] text-[#F4F5F8] cursor-pointer"
            >
              <PrevIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setAnchorDate(now);
                setSelectedDateKey(dateKeyFromDate(now));
              }}
              className="text-[12.5px] font-semibold text-[#818CF8] cursor-pointer"
            >
              {isFa ? 'امروز' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate((d) => stepLocalizedMonth(d, 1, lang))}
              aria-label="Next month"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--cf-surface-high)] text-[#F4F5F8] cursor-pointer"
            >
              <NextIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#8E95AD]">
            {weekdayHeaders.map((w, i) => (
              <div key={i} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthDays.map((day) => {
              const key = dateKeyFromDate(day);
              const inMonth = isSameLocalizedMonth(day, anchorDate, lang);
              const isSelected = key === selectedDateKey;
              const hasItems =
                projects.some((p) => formatDateInputValue(p.deadline) === key) ||
                tasks.some((tk) => tk.dateKey === key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDateKey(key)}
                  className={`relative rounded-xl min-h-[40px] flex flex-col items-center justify-center text-[12.5px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#6366F1] text-white'
                      : inMonth
                        ? 'text-[#F4F5F8] hover:bg-[var(--cf-surface-high)]'
                        : 'text-[#6B728E] opacity-50'
                  }`}
                >
                  <span className="tabular-nums">{getLocalizedDayNumber(day, lang)}</span>
                  {hasItems && (
                    <span
                      className={`h-1 w-1 rounded-full mt-0.5 ${
                        isSelected ? 'bg-white' : 'bg-[#818CF8]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section
          aria-label={isFa ? 'تقویم ۵ روزه' : 'Week schedule'}
          className="grid grid-cols-5 gap-1.5 rounded-2xl cf-glass p-1.5"
        >
          {dateStrip.map((item) => {
            const isSelected = item.key === selectedDateKey;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedDateKey(item.key)}
                className={`rounded-xl min-h-[52px] py-2 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#6366F1] text-white shadow-sm'
                    : 'text-[#8E95AD] hover:bg-[var(--cf-surface-high)]'
                }`}
              >
                <span className="text-[11px] font-semibold tracking-wide">{item.weekday}</span>
                <span className="font-mono text-[14px] font-semibold tabular-nums">
                  {item.dayNum}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {/* Next Hard Lock Gradient Hero Card */}
      {nextHardLock && (
        <Link
          to={`/projects/${nextHardLock.id}`}
          className="block rounded-2xl p-4 text-white cf-on-accent shadow-md transition-transform active:scale-[0.99]"
          style={{
            background:
              'linear-gradient(135deg, var(--cf-primary) 0%, var(--cf-primary-hover) 58%, color-mix(in srgb, var(--cf-primary) 65%, #000000) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-white/90">
            <span className="text-[12px] font-semibold">
              {isFa ? 'نزدیک‌ترین ددلاین' : 'Next Hard Lock'}
            </span>
            <span className="font-mono text-[12px] tabular-nums">
              {formatLocalizedShortDate(nextHardLock.deadline, lang)} ({nextLockCountdown})
            </span>
          </div>
          <h2 className="font-display text-[17px] font-semibold text-white mt-1.5 truncate">
            {nextHardLock.title}
          </h2>
          <div className="flex items-center justify-between gap-2 mt-1.5 text-[12px] font-mono text-white/85">
            <span>
              {t.videoType[nextHardLock.videoType]} • {nextHardLock.aspectRatio} •{' '}
              {nextHardLock.clientName}
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </div>
        </Link>
      )}

      {/* iOS Segmented Filter Control */}
      <section
        aria-label={isFa ? 'فیلترها' : 'Schedule filters'}
        className="grid grid-cols-3 rounded-full cf-glass p-1"
      >
        {(
          [
            { id: 'ALL', label: isFa ? 'همه موارد' : 'All Cuts' },
            { id: 'LOCKS', label: isFa ? 'ددلاین‌ها' : 'Hard Locks' },
            { id: 'TASKS', label: isFa ? 'تسک‌ها' : 'Tasks' },
          ] as Array<{ id: SegmentFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSegment(tab.id)}
            className={`rounded-full min-h-[38px] text-[12.5px] font-semibold transition-all cursor-pointer ${
              segment === tab.id
                ? 'bg-[#6366F1] text-white shadow-sm'
                : 'text-[#8E95AD] hover:text-[#F4F5F8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </section>

      {/* Timeline List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
            {formatLocalizedFullDate(selectedDateKey, lang)}
          </h2>
          <span className="font-mono text-[12px] text-[#8E95AD] tabular-nums">
            {toLocalizedDigits(visibleProjects.length + (showTasks ? dayTasks.length : 0), lang)}{' '}
            {isFa ? 'مورد' : 'ITEMS'}
          </span>
        </div>

        {loading ? (
          <div className="h-36 rounded-2xl cf-glass animate-pulse" />
        ) : visibleProjects.length === 0 && (!showTasks || dayTasks.length === 0) ? (
          <div className="rounded-2xl cf-glass p-8 text-center space-y-2">
            <Clock className="h-6 w-6 mx-auto text-[#8E95AD]" />
            <p className="text-[13.5px] font-medium text-[#F4F5F8]">
              {isFa ? 'برای این روز برنامه‌ای ثبت نشده' : 'No edits or tasks scheduled for this day'}
            </p>
            <p className="text-[12px] text-[#8E95AD]">
              {isFa
                ? 'از تب «پروژه جدید» یا «هوش مصنوعی» کار جدید اضافه کنید.'
                : 'Use Add Project or AI Agent to schedule work.'}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl cf-glass divide-y divide-[var(--cf-border)] overflow-hidden">
            {visibleProjects.map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className="p-4 flex items-start gap-3 hover:bg-[var(--cf-surface-high)] transition-colors min-h-[60px]"
              >
                <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#6366F1]/15 text-[#818CF8] shrink-0">
                  <Film className="h-4 w-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[14.5px] font-semibold text-[#F4F5F8] truncate">
                      {project.title}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                        project.priority === 'URGENT' || project.priority === 'HIGH'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-[#6366F1]/15 text-[#818CF8]'
                      }`}
                    >
                      {t.priority[project.priority]}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#8E95AD] mt-0.5 truncate">
                    {project.clientName} • {t.videoType[project.videoType]} ({project.aspectRatio})
                  </p>
                </div>
              </Link>
            ))}

            {showTasks &&
              dayTasks.map((task) => {
                const prioLabel: Record<TaskPriority, string> = {
                  HIGH: t.taskPriority.HIGH,
                  MEDIUM: t.taskPriority.MEDIUM,
                  LOW: t.taskPriority.LOW,
                };
                return (
                  <div key={task.id} className="p-4 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void onUpdateTask(task.id, { completed: !task.completed })}
                      aria-label={task.title}
                      className="inline-flex items-center justify-center w-8 h-8 -m-1 text-[#818CF8] shrink-0 cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-[#8E95AD]" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`font-display text-[14.5px] font-semibold ${
                            task.completed
                              ? 'line-through text-[#8E95AD]'
                              : 'text-[#F4F5F8]'
                          }`}
                        >
                          {task.title}
                        </h3>
                        <span className="rounded-full bg-[var(--cf-surface-high)] px-2.5 py-0.5 text-[11px] font-medium text-[#8E95AD] shrink-0">
                          {prioLabel[task.priority]}
                        </span>
                      </div>
                      {task.notes && (
                        <p className="text-[12.5px] text-[#8E95AD] mt-0.5">{task.notes}</p>
                      )}
                      {task.projectTitle && (
                        <p className="text-[12px] text-[#818CF8] mt-1 truncate">
                          {task.projectTitle}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
