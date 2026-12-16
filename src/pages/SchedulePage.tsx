import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Clock, ExternalLink, Film } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  formatLocalizedFullDate,
  formatLocalizedShortDate,
  getLocalizedDayNumber,
  toLocalizedDigits,
} from '../lib/jalali';
import {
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
}

type SegmentFilter = 'ALL' | 'LOCKS' | 'TASKS';

export function SchedulePage({
  projects,
  tasks,
  loading,
  onUpdateTask,
}: SchedulePageProps) {
  const { lang, t } = useLanguage();
  const isFa = lang === 'fa';
  const todayKey = dateKeyFromDate(new Date());

  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [segment, setSegment] = useState<SegmentFilter>('ALL');

  // 5-day strip centered around today (-1, 0, +1, +2, +3)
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

  // Next active hard-lock project
  const nextHardLock = useMemo(() => {
    return projects
      .filter((p) => p.status !== 'DELIVERED')
      .sort((a, b) => a.deadline.localeCompare(b.deadline))[0] ?? null;
  }, [projects]);

  const dayProjects = useMemo(
    () =>
      projects.filter((p) => formatDateInputValue(p.deadline) === selectedDateKey),
    [projects, selectedDateKey]
  );

  const dayTasks = useMemo(
    () => tasks.filter((tk) => tk.dateKey === selectedDateKey),
    [tasks, selectedDateKey]
  );

  const nextLockCountdown = useMemo(() => {
    if (!nextHardLock) return '';
    const days = daysUntilDateKey(formatDateInputValue(nextHardLock.deadline));
    if (days < 0) return isFa ? `${toLocalizedDigits(Math.abs(days), lang)} روز تأخیر` : `${Math.abs(days)}d overdue`;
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

  return (
    <div className="space-y-5">
      {/* Clean iOS 5-Day Date Strip */}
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
              className={`rounded-xl py-2.5 flex flex-col items-center gap-0.5 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#6366F1] text-white shadow-sm'
                  : 'text-[#8E95AD] hover:bg-[#181C2B]/60'
              }`}
            >
              <span className="text-[10.5px] font-semibold tracking-wide">{item.weekday}</span>
              <span className="font-mono text-[14px] font-semibold tabular-nums">
                {item.dayNum}
              </span>
            </button>
          );
        })}
      </section>

      {/* Next Hard Lock Blue Gradient Hero Card */}
      {nextHardLock && (
        <Link
          to={`/projects/${nextHardLock.id}`}
          className="block rounded-2xl p-4 text-white shadow-md transition-transform active:scale-[0.99]"
          style={{
            background:
              'linear-gradient(135deg, var(--cf-primary) 0%, #004AC6 52%, #00668A 100%)',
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
          <div className="flex items-center justify-between gap-2 mt-1.5 text-[11.5px] font-mono text-white/85">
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
            className={`rounded-full py-1.5 text-[12px] font-semibold transition-all cursor-pointer ${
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
          <span className="font-mono text-[11px] text-[#8E95AD] tabular-nums">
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
          <div className="rounded-2xl cf-glass divide-y divide-[#23283B]/60 overflow-hidden">
            {visibleProjects.map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className="p-4 flex items-start gap-3 hover:bg-[#181C2B]/40 transition-colors"
              >
                <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#6366F1]/15 text-[#818CF8] shrink-0">
                  <Film className="h-3.5 w-3.5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[14.5px] font-semibold text-[#F4F5F8] truncate">
                      {project.title}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold shrink-0 ${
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
                      className="mt-0.5 text-[#818CF8] shrink-0 cursor-pointer"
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
                        <span className="rounded-full bg-[#181C2B] px-2 py-0.5 text-[10.5px] font-medium text-[#8E95AD] shrink-0">
                          {prioLabel[task.priority]}
                        </span>
                      </div>
                      {task.notes && (
                        <p className="text-[12.5px] text-[#8E95AD] mt-0.5">{task.notes}</p>
                      )}
                      {task.projectTitle && (
                        <p className="text-[11.5px] text-[#818CF8] mt-1 truncate">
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
