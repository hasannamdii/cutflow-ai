import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListTodo,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import {
  ENGLISH_WEEKDAYS_SHORT,
  formatLocalizedFullDate,
  formatLocalizedMonthYear,
  formatLocalizedShortDate,
  formatLocalizedWeekRange,
  getLocalizedDayNumber,
  getLocalizedMonthGridDays,
  getLocalizedWeekGridDays,
  isSameLocalizedMonth,
  parseDateKey,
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
  type WorkloadOptimizationPlan,
} from '../types';
import { useToast } from '../components/ToastProvider';

interface CalendarPageProps {
  projects: ProjectDTO[];
  tasks: DailyTaskDTO[];
  loading: boolean;
  onCreateTask: (payload: {
    dateKey: string;
    title: string;
    notes?: string;
    priority: TaskPriority;
    reminderDaysBefore: number | null;
    projectId: string | null;
  }) => Promise<DailyTaskDTO>;
  onUpdateTask: (
    id: string,
    payload: Partial<{
      title: string;
      notes: string;
      completed: boolean;
      priority: TaskPriority;
      reminderDaysBefore: number | null;
      reminderDismissed: boolean;
      projectId: string | null;
    }>
  ) => Promise<DailyTaskDTO>;
  onDeleteTask: (id: string) => Promise<void>;
}

const TASK_PRIORITY_STYLE: Record<TaskPriority, string> = {
  LOW: 'text-[#8E95AD]',
  MEDIUM: 'text-sky-300',
  HIGH: 'text-amber-400',
};

export function CalendarPage({
  projects,
  tasks,
  loading,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: CalendarPageProps) {
  const { lang, isRtl, t } = useLanguage();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const taskInputRef = useRef<HTMLInputElement>(null);

  const todayKey = dateKeyFromDate(new Date());

  const [calendarView, setCalendarView] = useState<'month' | 'week'>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [rightTab, setRightTab] = useState<'todo' | 'ai'>('todo');
  const [todoScope, setTodoScope] = useState<'day' | 'upcoming'>('day');

  // Add task inline form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [newTaskReminder, setNewTaskReminder] = useState<string>('1'); // default: 1 day before!
  const [newTaskProjectId, setNewTaskProjectId] = useState<string>('');
  const [submittingTask, setSubmittingTask] = useState(false);

  // Conflict & AI Optimizer state
  const [limitPer48h, setLimitPer48h] = useState<number>(2);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiPlan, setAiPlan] = useState<WorkloadOptimizationPlan | null>(null);

  // Sync `?date=YYYY-MM-DD` from ReminderBell jump links
  const queryDate = searchParams.get('date');
  useEffect(() => {
    if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate)) {
      setSelectedDateKey(queryDate);
      setAnchorDate(parseDateKey(queryDate));
      setRightTab('todo');
      setTodoScope('day');
    }
  }, [queryDate]);

  const projectsByDate = useMemo(() => {
    const map = new Map<string, ProjectDTO[]>();
    for (const p of projects) {
      const key = formatDateInputValue(p.deadline);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [projects]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, DailyTaskDTO[]>();
    for (const task of tasks) {
      const list = map.get(task.dateKey) ?? [];
      list.push(task);
      map.set(task.dateKey, list);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = useMemo(
    () => tasksByDate.get(selectedDateKey) ?? [],
    [tasksByDate, selectedDateKey]
  );

  const selectedDayProjects = useMemo(
    () => projectsByDate.get(selectedDateKey) ?? [],
    [projectsByDate, selectedDateKey]
  );

  const upcomingTasks = useMemo(() => {
    return [...tasks]
      .filter((task) => !task.completed || daysUntilDateKey(task.dateKey) >= 0)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [tasks]);

  const conflicts = useMemo(
    () => computeConflictWindows(projects, limitPer48h),
    [projects, limitPer48h]
  );

  const conflictProjectIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of conflicts) {
      for (const id of c.projectIds) set.add(id);
    }
    return set;
  }, [conflicts]);

  const conflictDates = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) {
      if (conflictProjectIds.has(p.id)) {
        set.add(formatDateInputValue(p.deadline));
      }
    }
    return set;
  }, [projects, conflictProjectIds]);

  const gridDays = useMemo(
    () =>
      calendarView === 'month'
        ? getLocalizedMonthGridDays(anchorDate, lang)
        : getLocalizedWeekGridDays(anchorDate, lang),
    [calendarView, anchorDate, lang]
  );

  const weekdays = lang === 'fa' ? PERSIAN_WEEKDAYS_SHORT : ENGLISH_WEEKDAYS_SHORT;

  const periodLabel = useMemo(() => {
    if (calendarView === 'month') {
      return formatLocalizedMonthYear(anchorDate, lang);
    }
    return formatLocalizedWeekRange(gridDays[0], gridDays[6], lang);
  }, [calendarView, anchorDate, gridDays, lang]);

  const stepPeriod = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      if (calendarView === 'month') {
        return stepLocalizedMonth(prev, direction, lang);
      }
      return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
    });
  };

  const handleSelectDay = (dateKey: string, focusInput = false) => {
    setSelectedDateKey(dateKey);
    setRightTab('todo');
    setTodoScope('day');
    if (searchParams.get('date')) {
      setSearchParams({}, { replace: true });
    }
    if (focusInput) {
      setTimeout(() => {
        taskInputRef.current?.focus();
      }, 40);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    setSubmittingTask(true);
    try {
      const reminderDaysBefore = newTaskReminder === 'OFF' ? null : Number(newTaskReminder);
      await onCreateTask({
        dateKey: selectedDateKey,
        title: trimmed,
        notes: newTaskNotes.trim(),
        priority: newTaskPriority,
        reminderDaysBefore,
        projectId: newTaskProjectId || null,
      });
      setNewTaskTitle('');
      setNewTaskNotes('');
      setNewTaskProjectId('');
      notify(t.calendar.todo.taskSaved);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleToggleTask = async (task: DailyTaskDTO) => {
    try {
      await onUpdateTask(task.id, { completed: !task.completed });
      if (!task.completed) {
        notify(t.calendar.todo.taskCompleted);
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleChangeTaskReminder = async (task: DailyTaskDTO, value: string) => {
    const reminderDaysBefore = value === 'OFF' ? null : Number(value);
    try {
      await onUpdateTask(task.id, {
        reminderDaysBefore,
        reminderDismissed: false,
      });
      notify(t.calendar.todo.taskUpdated);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await onDeleteTask(taskId);
      notify(t.calendar.todo.taskDeleted);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleRunOptimizer = async () => {
    setAnalyzing(true);
    setRightTab('ai');
    try {
      const result = await api.analyzeWorkload(limitPer48h, lang);
      setAiPlan(result.plan);
      notify(t.toasts.scheduleReady);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const getCardStyle = (project: ProjectDTO) => {
    if (project.status === 'DELIVERED') {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400/50';
    }
    if (project.priority === 'URGENT') {
      return 'border-rose-500/40 bg-rose-500/12 text-rose-200 hover:border-rose-400/60';
    }
    if (project.priority === 'HIGH') {
      return 'border-amber-500/40 bg-amber-500/12 text-amber-200 hover:border-amber-400/60';
    }
    return 'border-indigo-500/35 bg-indigo-500/12 text-indigo-200 hover:border-indigo-400/55';
  };

  const completedSelectedCount = selectedDayTasks.filter((task) => task.completed).length;

  const renderTaskRow = (task: DailyTaskDTO, showDateBadge = false) => {
    const days = daysUntilDateKey(task.dateKey);
    const hasActiveReminder =
      !task.completed &&
      !task.reminderDismissed &&
      task.reminderDaysBefore !== null &&
      days <= task.reminderDaysBefore &&
      days >= -7;

    return (
      <li
        key={task.id}
        className="rounded-md border border-[#23283B] bg-[#0D0F17] p-3 space-y-2 transition-colors hover:border-[#323A55]"
      >
        <div className="flex items-start justify-between gap-2.5">
          <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
            <input
              type="checkbox"
              checked={task.completed}
              onChange={() => void handleToggleTask(task)}
              className="mt-0.5 h-4 w-4 rounded border-[#363E5B] bg-[#121520] accent-[#6366F1] cursor-pointer shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p
                className={`text-[13px] font-medium leading-snug ${
                  task.completed ? 'line-through text-[#6B728E]' : 'text-[#F4F5F8]'
                }`}
              >
                {task.title}
              </p>
              {task.notes && (
                <p className="mt-0.5 text-[12px] text-[#8E95AD] leading-relaxed">{task.notes}</p>
              )}
            </div>
          </label>

          <button
            type="button"
            onClick={() => void handleDeleteTask(task.id)}
            aria-label={t.dashboard.delete}
            className="rounded p-1 text-[#6B728E] hover:bg-rose-500/15 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#23283B]/70 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#8E95AD]">
            {showDateBadge && (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectDay(task.dateKey)}
                  className="text-indigo-300 hover:text-indigo-200 font-medium cursor-pointer tabular-nums"
                >
                  {formatLocalizedShortDate(task.dateKey, lang)}
                </button>
                <span className="text-[#49506B]">·</span>
              </>
            )}
            <span className={TASK_PRIORITY_STYLE[task.priority]}>
              {t.taskPriority[task.priority]}
            </span>
            {task.projectId && task.projectTitle && (
              <>
                <span className="text-[#49506B]">·</span>
                <Link
                  to={`/projects/${task.projectId}`}
                  className="text-[#A2A9C0] hover:text-white truncate max-w-[140px]"
                >
                  {task.projectTitle}
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {task.reminderDaysBefore !== null ? (
              <Bell
                className={`h-3 w-3 shrink-0 ${
                  hasActiveReminder ? 'text-amber-400' : 'text-indigo-400'
                }`}
              />
            ) : (
              <BellOff className="h-3 w-3 shrink-0 text-[#4E556E]" />
            )}
            <select
              aria-label={t.calendar.todo.editReminder}
              value={task.reminderDaysBefore === null ? 'OFF' : String(task.reminderDaysBefore)}
              onChange={(e) => void handleChangeTaskReminder(task, e.target.value)}
              className="bg-transparent text-[11px] text-[#A2A9C0] hover:text-white focus:outline-none cursor-pointer"
            >
              <option value="OFF" className="bg-[#0D0F17]">
                {t.calendar.todo.reminderOptOff}
              </option>
              <option value="0" className="bg-[#0D0F17]">
                {t.calendar.todo.reminderOpt0}
              </option>
              <option value="1" className="bg-[#0D0F17]">
                {t.calendar.todo.reminderOpt1}
              </option>
              <option value="2" className="bg-[#0D0F17]">
                {t.calendar.todo.reminderOpt2}
              </option>
            </select>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#F4F5F8]">
            {t.calendar.title}
          </h1>
          <p className="text-[13.5px] text-[#8E95AD] mt-1">{t.calendar.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Adjustable 48h Limit */}
          <div className="flex items-center gap-2 rounded-md border border-[#23283B] bg-[#121520] px-3 py-1.5">
            <label htmlFor="limit-48h" className="text-[12px] text-[#8E95AD] whitespace-nowrap">
              {t.calendar.limit48h}
            </label>
            <select
              id="limit-48h"
              value={limitPer48h}
              onChange={(e) => setLimitPer48h(Number(e.target.value))}
              className="bg-transparent font-mono text-[12.5px] font-medium text-[#F4F5F8] focus:outline-none cursor-pointer"
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n} className="bg-[#0D0F17]">
                  {toLocalizedDigits(t.calendar.maxEdits(n), lang)}
                </option>
              ))}
            </select>
          </div>

          {/* Month / Week Switcher */}
          <div className="inline-flex items-center rounded-md border border-[#23283B] bg-[#0D0F17] p-0.5">
            <button
              type="button"
              onClick={() => setCalendarView('month')}
              className={`rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                calendarView === 'month'
                  ? 'bg-[#181C2B] text-white'
                  : 'text-[#8E95AD] hover:text-[#F4F5F8]'
              }`}
            >
              {t.calendar.monthly}
            </button>
            <button
              type="button"
              onClick={() => setCalendarView('week')}
              className={`rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                calendarView === 'week'
                  ? 'bg-[#181C2B] text-white'
                  : 'text-[#8E95AD] hover:text-[#F4F5F8]'
              }`}
            >
              {t.calendar.weekly}
            </button>
          </div>

          {/* AI Schedule Optimizer CTA */}
          <button
            type="button"
            onClick={() => void handleRunOptimizer()}
            disabled={analyzing || loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-3.5 py-2 text-[12.5px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{t.calendar.analyzing}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t.calendar.optimizeBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Conflict Detector Banner */}
      <section
        aria-label={t.calendar.title}
        className={`rounded-lg border p-4 ${
          conflicts.length > 0
            ? 'border-amber-500/35 bg-amber-500/[0.07]'
            : 'border-[#23283B] bg-[#121520]'
        }`}
      >
        {conflicts.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-300">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <h2 className="font-display text-[14px] font-semibold">
                  {toLocalizedDigits(t.calendar.conflictTitle(conflicts.length), lang)}
                </h2>
              </div>
              <span className="font-mono text-[12px] text-amber-200/80 tabular-nums">
                {toLocalizedDigits(t.calendar.threshold(limitPer48h), lang)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="rounded-md border border-amber-500/25 bg-[#0D0F17]/90 px-4 py-3"
                >
                  <p className="text-[13px] font-medium text-[#F4F5F8]">
                    {lang === 'fa'
                      ? `${toLocalizedDigits(conflict.count, 'fa')} پروژه در بازه ${formatLocalizedShortDate(
                          conflict.startDate,
                          'fa'
                        )} تا ${formatLocalizedShortDate(conflict.endDate, 'fa')}`
                      : conflict.summary}
                  </p>
                  <p className="mt-1 text-[12px] text-[#A2A9C0]">
                    {t.calendar.overlappingEdits} {conflict.projectTitles.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <p className="text-[13px] text-[#C5CBDC]">
                <span className="font-medium text-[#F4F5F8]">{t.calendar.noConflictBold}</span>{' '}
                {toLocalizedDigits(t.calendar.noConflictDesc(limitPer48h), lang)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Interactive Calendar Grid + Daily To-Do & AI Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Calendar Surface */}
        <div className="xl:col-span-8 rounded-lg border border-[#23283B] bg-[#121520] overflow-hidden">
          {/* Calendar Toolbar */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#23283B] bg-[#0D0F17]">
            <div className="flex items-center gap-2.5">
              <CalendarIcon className="h-4 w-4 text-[#8E95AD]" />
              <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                {periodLabel}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                aria-label="Previous period"
                className="rounded border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] p-1.5 text-[#C5CBDC] transition-colors cursor-pointer"
              >
                {isRtl ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setAnchorDate(now);
                  setSelectedDateKey(dateKeyFromDate(now));
                }}
                className="rounded border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-3 py-1 text-[12px] font-medium text-[#C5CBDC] transition-colors cursor-pointer"
              >
                {t.calendar.today}
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                aria-label="Next period"
                className="rounded border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] p-1.5 text-[#C5CBDC] transition-colors cursor-pointer"
              >
                {isRtl ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Weekday Header */}
          <div className="grid grid-cols-7 border-b border-[#23283B] bg-[#0D0F17]/60">
            {weekdays.map((day) => (
              <div
                key={day}
                className="py-2.5 px-2 text-[11.5px] font-medium text-[#8E95AD] text-center"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 border-collapse">
            {gridDays.map((dayObj) => {
              const key = dateKeyFromDate(dayObj);
              const isCurrentMonth = isSameLocalizedMonth(dayObj, anchorDate, lang);
              const isToday = key === todayKey;
              const isSelected = key === selectedDateKey;
              const dayProjects = projectsByDate.get(key) ?? [];
              const dayTasks = tasksByDate.get(key) ?? [];
              const completedDayTasks = dayTasks.filter((task) => task.completed).length;
              const isConflictDay = conflictDates.has(key);

              return (
                <div
                  key={key}
                  onClick={() => handleSelectDay(key)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectDay(key);
                    }
                  }}
                  className={`group relative border-e border-b border-[#23283B] ${
                    calendarView === 'week' ? 'min-h-[290px]' : 'min-h-[124px]'
                  } p-2 transition-colors cursor-pointer focus:outline-none ${
                    isSelected
                      ? 'bg-[#181C2B] ring-1 ring-inset ring-[#6366F1]'
                      : isConflictDay
                        ? 'bg-amber-500/[0.05] hover:bg-[#161A29]'
                        : isCurrentMonth || calendarView === 'week'
                          ? 'bg-[#121520] hover:bg-[#161A29]'
                          : 'bg-[#0B0D14] hover:bg-[#121520]'
                  }`}
                >
                  {/* Day Header: Number + Crunch + Quick '+' Add Task */}
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span
                      className={`font-mono text-[12px] tabular-nums ${
                        isToday
                          ? 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#6366F1] text-white font-semibold'
                          : isSelected
                            ? 'text-indigo-300 font-semibold'
                            : isCurrentMonth || calendarView === 'week'
                              ? 'text-[#C5CBDC]'
                              : 'text-[#4E556E]'
                      }`}
                    >
                      {getLocalizedDayNumber(dayObj, lang)}
                    </span>

                    <div className="flex items-center gap-1">
                      {isConflictDay && (
                        <span className="text-[10px] font-medium text-amber-400">
                          {t.calendar.crunchBadge}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectDay(key, true);
                        }}
                        title={t.calendar.addTaskOnDay}
                        aria-label={t.calendar.addTaskOnDay}
                        className={`rounded p-0.5 text-[#8E95AD] hover:bg-[#23283B] hover:text-white transition-opacity cursor-pointer ${
                          isSelected ? 'opacity-100' : 'opacity-40 group-hover:opacity-100'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Project Deadlines */}
                  <div className="space-y-1">
                    {dayProjects.map((project) => (
                      <Link
                        key={project.id}
                        to={`/projects/${project.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className={`block rounded border px-1.5 py-1 transition-colors ${getCardStyle(
                          project
                        )}`}
                      >
                        <p className="text-[11px] font-medium leading-tight truncate">
                          {project.title}
                        </p>
                        <p className="mt-0.5 text-[10px] opacity-80 truncate">
                          {project.clientName} · {t.priority[project.priority]}
                        </p>
                      </Link>
                    ))}

                    {/* Daily To-Do Preview */}
                    {dayTasks.slice(0, calendarView === 'week' ? 6 : 2).map((task) => (
                      <div
                        key={task.id}
                        className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] ${
                          task.completed
                            ? 'border-[#23283B] bg-[#0D0F17]/70 text-[#6B728E] line-through'
                            : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            task.completed
                              ? 'bg-emerald-500'
                              : task.priority === 'HIGH'
                                ? 'bg-amber-400'
                                : 'bg-cyan-400'
                          }`}
                        />
                        <span className="truncate flex-1">{task.title}</span>
                        {!task.completed && task.reminderDaysBefore !== null && (
                          <Bell className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                        )}
                      </div>
                    ))}

                    {dayTasks.length > (calendarView === 'week' ? 6 : 2) && (
                      <p className="text-[10px] text-[#8E95AD] px-1 tabular-nums">
                        +{toLocalizedDigits(
                          dayTasks.length - (calendarView === 'week' ? 6 : 2),
                          lang
                        )}{' '}
                        ({toLocalizedDigits(
                          t.calendar.tasksCount(completedDayTasks, dayTasks.length),
                          lang
                        )})
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="px-5 py-3 border-t border-[#23283B] bg-[#0D0F17] flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-[#8E95AD]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/40 border border-rose-400/60" />
              {t.calendar.legend.urgent}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/40 border border-amber-400/60" />
              {t.calendar.legend.high}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500/40 border border-indigo-400/60" />
              {t.calendar.legend.standard}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40 border border-emerald-400/60" />
              {t.calendar.legend.delivered}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cyan-500/30 border border-cyan-400/50" />
              {t.calendar.legend.task}
            </span>
          </div>
        </div>

        {/* Right Column: Daily To-Do List + AI Editing Schedule */}
        <aside className="xl:col-span-4 rounded-lg border border-[#23283B] bg-[#121520] overflow-hidden">
          {/* Two-Tab Header */}
          <div className="grid grid-cols-2 border-b border-[#23283B] bg-[#0D0F17]">
            <button
              type="button"
              onClick={() => setRightTab('todo')}
              className={`flex items-center justify-center gap-1.5 py-3 px-3 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                rightTab === 'todo'
                  ? 'border-[#6366F1] text-white bg-[#121520]'
                  : 'border-transparent text-[#8E95AD] hover:text-white'
              }`}
            >
              <ListTodo className="h-3.5 w-3.5" />
              <span>{t.calendar.tabs.todo}</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ai')}
              className={`flex items-center justify-center gap-1.5 py-3 px-3 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                rightTab === 'ai'
                  ? 'border-[#6366F1] text-white bg-[#121520]'
                  : 'border-transparent text-[#8E95AD] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>{t.calendar.tabs.aiSchedule}</span>
            </button>
          </div>

          {rightTab === 'todo' ? (
            <div className="p-5 space-y-4">
              {/* Selected Date & Scope Toggle */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8] truncate">
                      {formatLocalizedFullDate(selectedDateKey, lang)}
                    </h2>
                    <p className="text-[11.5px] text-[#8E95AD] mt-0.5 tabular-nums">
                      {toLocalizedDigits(
                        t.calendar.todo.completedCount(
                          completedSelectedCount,
                          selectedDayTasks.length
                        ),
                        lang
                      )}
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-md border border-[#23283B] bg-[#0D0F17] p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setTodoScope('day')}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        todoScope === 'day'
                          ? 'bg-[#181C2B] text-white'
                          : 'text-[#8E95AD] hover:text-white'
                      }`}
                    >
                      {t.calendar.todo.selectedDayMode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTodoScope('upcoming')}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        todoScope === 'upcoming'
                          ? 'bg-[#181C2B] text-white'
                          : 'text-[#8E95AD] hover:text-white'
                      }`}
                    >
                      {t.calendar.todo.upcomingMode}
                    </button>
                  </div>
                </div>
              </div>

              {/* Add Daily Task Form */}
              <form
                onSubmit={handleAddTask}
                className="rounded-lg border border-[#23283B] bg-[#0D0F17] p-3.5 space-y-2.5"
              >
                <input
                  ref={taskInputRef}
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={t.calendar.todo.addPlaceholder}
                  required
                  className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />

                <input
                  type="text"
                  value={newTaskNotes}
                  onChange={(e) => setNewTaskNotes(e.target.value)}
                  placeholder={t.calendar.todo.notesPlaceholder}
                  className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-1.5 text-[12px] text-[#C5CBDC] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#8E95AD] mb-1">
                      {t.calendar.todo.reminderLabel}
                    </label>
                    <select
                      value={newTaskReminder}
                      onChange={(e) => setNewTaskReminder(e.target.value)}
                      className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2 py-1.5 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                    >
                      <option value="1">{t.calendar.todo.reminderOpt1}</option>
                      <option value="0">{t.calendar.todo.reminderOpt0}</option>
                      <option value="2">{t.calendar.todo.reminderOpt2}</option>
                      <option value="OFF">{t.calendar.todo.reminderOptOff}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#8E95AD] mb-1">
                      {t.calendar.todo.priorityLabel}
                    </label>
                    <select
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                      className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2 py-1.5 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                    >
                      <option value="LOW">{t.taskPriority.LOW}</option>
                      <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
                      <option value="HIGH">{t.taskPriority.HIGH}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[#8E95AD] mb-1">
                    {t.calendar.todo.projectLabel}
                  </label>
                  <select
                    value={newTaskProjectId}
                    onChange={(e) => setNewTaskProjectId(e.target.value)}
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-1.5 text-[12px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                  >
                    <option value="">{t.calendar.todo.noProject}</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.clientName})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submittingTask || !newTaskTitle.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-3.5 py-2 text-[12.5px] font-medium text-white transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{submittingTask ? t.calendar.todo.adding : t.calendar.todo.addButton}</span>
                </button>
              </form>

              {/* Selected Day Project Deadlines */}
              {todoScope === 'day' && selectedDayProjects.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11.5px] font-medium text-[#8E95AD]">
                    {t.calendar.todo.dayDeadlines}
                  </p>
                  {selectedDayProjects.map((project) => (
                    <Link
                      key={project.id}
                      to={`/projects/${project.id}`}
                      className={`block rounded-md border px-3 py-2 text-[12.5px] transition-colors ${getCardStyle(
                        project
                      )}`}
                    >
                      <p className="font-medium truncate">{project.title}</p>
                      <p className="text-[11px] opacity-80">
                        {project.clientName} · {t.status[project.status]}
                      </p>
                    </Link>
                  ))}
                </div>
              )}

              {/* Task Items */}
              {todoScope === 'day' ? (
                selectedDayTasks.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#23283B] px-4 py-7 text-center">
                    <p className="text-[13px] font-medium text-[#C5CBDC]">
                      {t.calendar.todo.emptyDayTitle}
                    </p>
                    <p className="mt-1 text-[12px] text-[#6B728E] leading-relaxed">
                      {t.calendar.todo.emptyDayDesc}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2">{selectedDayTasks.map((task) => renderTaskRow(task))}</ul>
                )
              ) : upcomingTasks.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#23283B] px-4 py-7 text-center">
                  <p className="text-[13px] font-medium text-[#C5CBDC]">
                    {t.calendar.todo.emptyUpcomingTitle}
                  </p>
                  <p className="mt-1 text-[12px] text-[#6B728E] leading-relaxed">
                    {t.calendar.todo.emptyUpcomingDesc}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {upcomingTasks.map((task) => renderTaskRow(task, true))}
                </ul>
              )}
            </div>
          ) : (
            /* AI Editing Schedule Tab */
            <div className="p-5 space-y-4">
              <div className="pb-3 border-b border-[#23283B]">
                <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                  {t.calendar.ai.title}
                </h2>
                <p className="text-[12px] text-[#8E95AD] mt-0.5">{t.calendar.ai.subtitle}</p>
              </div>

              {!aiPlan ? (
                <div className="py-4 space-y-4">
                  <p className="text-[13px] leading-relaxed text-[#A2A9C0]">
                    {t.calendar.ai.emptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunOptimizer()}
                    disabled={analyzing}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#6366F1]/50 bg-[#6366F1]/15 hover:bg-[#6366F1]/25 px-4 py-2.5 text-[13px] font-medium text-indigo-200 transition-colors cursor-pointer"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.calendar.ai.building}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>{t.calendar.ai.generateBtn}</span>
                      </>
                    )}
                  </button>

                  {/* Quick Upcoming Deadlines List */}
                  <div className="pt-4 border-t border-[#23283B]">
                    <p className="text-[12px] font-medium text-[#8E95AD] mb-2.5">
                      {t.calendar.ai.upcomingQueue}
                    </p>
                    <div className="space-y-2">
                      {projects
                        .filter((p) => p.status !== 'DELIVERED')
                        .slice(0, 5)
                        .map((p) => (
                          <Link
                            key={p.id}
                            to={`/projects/${p.id}`}
                            className="flex items-center justify-between gap-3 rounded-md border border-[#23283B] bg-[#0D0F17] hover:border-[#363E5B] px-3 py-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-[12.5px] font-medium text-[#F4F5F8] truncate">
                                {p.title}
                              </p>
                              <p className="text-[11.5px] text-[#8E95AD] truncate">
                                {t.videoType[p.videoType]} · {t.status[p.status]}
                              </p>
                            </div>
                            <span className="font-mono text-[11.5px] text-[#C5CBDC] tabular-nums shrink-0">
                              {formatLocalizedShortDate(p.deadline, lang)}
                            </span>
                          </Link>
                        ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-md border border-[#23283B] bg-[#0D0F17] p-3.5">
                    <p className="text-[13.5px] font-semibold text-[#F4F5F8]">{aiPlan.headline}</p>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#A2A9C0]">
                      {aiPlan.riskAssessment}
                    </p>
                    {aiPlan.isDemo && (
                      <p className="mt-2 text-[11px] text-amber-300/80">
                        {t.calendar.ai.demoBadge}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[12px] font-medium text-[#8E95AD]">
                      {t.calendar.ai.recommendedSequence}
                    </p>
                    {aiPlan.recommendedOrder.map((step, index) => (
                      <div
                        key={`${step.projectId}-${index}`}
                        className="rounded-md border border-[#23283B] bg-[#0D0F17] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/projects/${step.projectId}`}
                            className="text-[13px] font-semibold text-[#F4F5F8] hover:text-indigo-300 transition-colors"
                          >
                            {toLocalizedDigits(index + 1, lang)}. {step.projectTitle}
                          </Link>
                          <span className="font-mono text-[11px] text-[#8E95AD] tabular-nums shrink-0">
                            {t.calendar.ai.due} {formatLocalizedShortDate(step.deadline, lang)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-indigo-300 font-medium">
                          {step.suggestedStart}
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-[#A2A9C0]">
                          {step.rationale}
                        </p>
                      </div>
                    ))}
                  </div>

                  {aiPlan.tacticalTips.length > 0 && (
                    <div className="pt-3 border-t border-[#23283B]">
                      <p className="text-[12px] font-medium text-[#8E95AD] mb-2">
                        {t.calendar.ai.bufferTips}
                      </p>
                      <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-[#A2A9C0]">
                        {aiPlan.tacticalTips.map((tip, idx) => (
                          <li key={idx} className="flex gap-2">
                            <span className="text-indigo-400">·</span>
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
