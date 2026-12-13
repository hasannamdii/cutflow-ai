import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Edit3,
  ListTodo,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedFullDate, formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import {
  dateKeyFromDate,
  daysUntilDateKey,
  type DailyTaskDTO,
  type ProjectDTO,
  type TaskPriority,
} from '../types';
import { useToast } from '../components/ToastProvider';

interface TodoPageProps {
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
      dateKey: string;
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

type StatusFilter = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'OVERDUE';

const PRIO_COLOR: Record<TaskPriority, string> = {
  LOW: 'text-[#8E95AD] border-[#23283B]',
  MEDIUM: 'text-sky-400 border-sky-500/30',
  HIGH: 'text-amber-400 border-amber-500/40',
};

export function TodoPage({
  projects,
  tasks,
  loading,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: TodoPageProps) {
  const { lang, t } = useLanguage();
  const { notify } = useToast();
  const isFa = lang === 'fa';
  const todayKey = dateKeyFromDate(new Date());

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // New Task Form
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dateKey, setDateKey] = useState(todayKey);
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [reminder, setReminder] = useState<string>('1');
  const [projectId, setProjectId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Inline Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDateKey, setEditDateKey] = useState(todayKey);
  const [editPriority, setEditPriority] = useState<TaskPriority>('MEDIUM');
  const [editReminder, setEditReminder] = useState<string>('1');
  const [editProjectId, setEditProjectId] = useState<string>('');

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((x) => x.completed).length;
    const active = total - completed;
    const overdue = tasks.filter((x) => !x.completed && daysUntilDateKey(x.dateKey) < 0).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, active, overdue, pct };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...tasks]
      .filter((task) => {
        if (statusFilter === 'ACTIVE' && task.completed) return false;
        if (statusFilter === 'COMPLETED' && !task.completed) return false;
        if (statusFilter === 'OVERDUE' && (task.completed || daysUntilDateKey(task.dateKey) >= 0)) {
          return false;
        }
        if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
        if (projectFilter !== 'ALL' && (task.projectId ?? 'NONE') !== projectFilter) return false;
        if (q) {
          const hay = `${task.title} ${task.notes} ${task.projectTitle ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const prioRank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
        if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
        return prioRank[a.priority] - prioRank[b.priority];
      });
  }, [tasks, statusFilter, priorityFilter, projectFilter, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateTask({
        dateKey,
        title: title.trim(),
        notes: notes.trim(),
        priority,
        reminderDaysBefore: reminder === 'OFF' ? null : Number(reminder),
        projectId: projectId || null,
      });
      setTitle('');
      setNotes('');
      notify(isFa ? 'کار جدید اضافه شد' : 'Task added');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (task: DailyTaskDTO) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes);
    setEditDateKey(task.dateKey);
    setEditPriority(task.priority);
    setEditReminder(task.reminderDaysBefore === null ? 'OFF' : String(task.reminderDaysBefore));
    setEditProjectId(task.projectId ?? '');
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim()) return;
    try {
      await onUpdateTask(id, {
        title: editTitle.trim(),
        notes: editNotes.trim(),
        dateKey: editDateKey,
        priority: editPriority,
        reminderDaysBefore: editReminder === 'OFF' ? null : Number(editReminder),
        projectId: editProjectId || null,
      });
      setEditingId(null);
      notify(isFa ? 'کار با موفقیت ویرایش شد' : 'Task updated');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleMoveOverdueToToday = async () => {
    const overdueList = tasks.filter((x) => !x.completed && daysUntilDateKey(x.dateKey) < 0);
    if (overdueList.length === 0) return;
    try {
      await Promise.all(overdueList.map((x) => onUpdateTask(x.id, { dateKey: todayKey })));
      notify(
        isFa
          ? `${toLocalizedDigits(overdueList.length, lang)} کار معوق به امروز منتقل شد`
          : `Moved ${overdueList.length} overdue tasks to today`
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleClearCompleted = async () => {
    const completedList = tasks.filter((x) => x.completed);
    if (completedList.length === 0) return;
    try {
      await Promise.all(completedList.map((x) => onDeleteTask(x.id)));
      notify(
        isFa
          ? `${toLocalizedDigits(completedList.length, lang)} کار انجام‌شده پاک شد`
          : `Cleared ${completedList.length} completed tasks`
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#F4F5F8] flex items-center gap-2.5">
            <ListTodo className="h-6 w-6 text-[#818CF8]" />
            <span>{isFa ? 'لیست کارهای روزانه (To-Do List)' : 'Studio To-Do List'}</span>
          </h1>
          <p className="text-[13.5px] text-[#8E95AD] mt-1">
            {isFa
              ? 'مدیریت کامل کارها، اولویت‌ها، یادآورها و تسک‌های متصل به هر پروژه'
              : 'Track daily studio tasks, priorities, reminders, and project deliverables in one place.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stats.overdue > 0 && (
            <button
              type="button"
              onClick={() => void handleMoveOverdueToToday()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-[12px] font-medium text-amber-300 cursor-pointer"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>
                {isFa ? `انتقال معوق‌ها به امروز (${toLocalizedDigits(stats.overdue, lang)})` : `Reschedule Overdue (${stats.overdue})`}
              </span>
            </button>
          )}
          {stats.completed > 0 && (
            <button
              type="button"
              onClick={() => void handleClearCompleted()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-3 py-1.5 text-[12px] font-medium text-[#C5CBDC] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              <span>{isFa ? 'پاک کردن انجام‌شده‌ها' : 'Clear Completed'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Stats + Progress Bar */}
      <div className="rounded-lg border border-[#23283B] bg-[#121520] p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <p className="text-[11.5px] text-[#8E95AD]">{isFa ? 'کل کارها' : 'Total'}</p>
            <p className="font-mono text-[20px] font-semibold text-[#F4F5F8] tabular-nums">
              {toLocalizedDigits(stats.total, lang)}
            </p>
          </div>
          <div>
            <p className="text-[11.5px] text-[#8E95AD]">{isFa ? 'در حال انجام' : 'Active'}</p>
            <p className="font-mono text-[20px] font-semibold text-sky-400 tabular-nums">
              {toLocalizedDigits(stats.active, lang)}
            </p>
          </div>
          <div>
            <p className="text-[11.5px] text-[#8E95AD]">{isFa ? 'انجام‌شده' : 'Completed'}</p>
            <p className="font-mono text-[20px] font-semibold text-emerald-400 tabular-nums">
              {toLocalizedDigits(stats.completed, lang)}
            </p>
          </div>
          <div>
            <p className="text-[11.5px] text-[#8E95AD]">{isFa ? 'عقب‌افتاده' : 'Overdue'}</p>
            <p className="font-mono text-[20px] font-semibold text-rose-400 tabular-nums">
              {toLocalizedDigits(stats.overdue, lang)}
            </p>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11.5px] text-[#8E95AD]">
            <span>{isFa ? 'درصد پیشرفت' : 'Completion Progress'}</span>
            <span className="font-mono tabular-nums">{toLocalizedDigits(`${stats.pct}%`, lang)}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#0D0F17] overflow-hidden border border-[#23283B]">
            <div
              className="h-full bg-[#6366F1] transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Add Task Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-lg border border-[#23283B] bg-[#121520] p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.calendar.todo.addPlaceholder}
            required
            className="md:col-span-5 rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.calendar.todo.notesPlaceholder}
            className="md:col-span-4 rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[12.5px] text-[#C5CBDC] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
          />
          <input
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="md:col-span-3 rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[12.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="rounded-md border border-[#23283B] bg-[#0D0F17] px-2.5 py-2 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="HIGH">{t.taskPriority.HIGH}</option>
            <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
            <option value="LOW">{t.taskPriority.LOW}</option>
          </select>

          <select
            value={reminder}
            onChange={(e) => setReminder(e.target.value)}
            className="rounded-md border border-[#23283B] bg-[#0D0F17] px-2.5 py-2 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="1">{t.calendar.todo.reminderOpt1}</option>
            <option value="0">{t.calendar.todo.reminderOpt0}</option>
            <option value="2">{t.calendar.todo.reminderOpt2}</option>
            <option value="OFF">{t.calendar.todo.reminderOptOff}</option>
          </select>

          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-md border border-[#23283B] bg-[#0D0F17] px-2.5 py-2 text-[12px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="">{t.calendar.todo.noProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[12.5px] font-medium text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{submitting ? t.calendar.todo.adding : t.calendar.todo.addButton}</span>
          </button>
        </div>
      </form>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'ACTIVE', 'COMPLETED', 'OVERDUE'] as StatusFilter[]).map((key) => {
            const label =
              key === 'ALL'
                ? isFa
                  ? 'همه'
                  : 'All'
                : key === 'ACTIVE'
                  ? isFa
                    ? 'در حال انجام'
                    : 'Active'
                  : key === 'COMPLETED'
                    ? isFa
                      ? 'انجام‌شده'
                      : 'Completed'
                    : isFa
                      ? 'عقب‌افتاده'
                      : 'Overdue';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full border px-3 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                  statusFilter === key
                    ? 'border-[#6366F1] bg-[#6366F1] text-white'
                    : 'border-[#23283B] bg-[#121520] text-[#8E95AD] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-1.5 text-[12px] text-[#C5CBDC]"
          >
            <option value="ALL">{t.dashboard.allPriorities}</option>
            <option value="HIGH">{t.taskPriority.HIGH}</option>
            <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
            <option value="LOW">{t.taskPriority.LOW}</option>
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-1.5 text-[12px] text-[#C5CBDC] max-w-[180px]"
          >
            <option value="ALL">{isFa ? 'همه پروژه‌ها' : 'All Projects'}</option>
            <option value="NONE">{t.calendar.todo.noProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full md:w-64">
          <Search className="h-3.5 w-3.5 text-[#6B728E] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isFa ? 'جستجو در کارها...' : 'Search tasks...'}
            className="w-full rounded-md border border-[#23283B] bg-[#121520] ps-8 pe-3 py-1.5 text-[12.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="h-40 rounded-lg border border-[#23283B] bg-[#121520] animate-pulse" />
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-lg border border-[#23283B] bg-[#121520] p-10 text-center text-[13.5px] text-[#8E95AD]">
          {isFa ? 'کاری با این فیلتر یافت نشد.' : 'No tasks match your current filters.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const days = daysUntilDateKey(task.dateKey);
            const isOverdue = !task.completed && days < 0;
            const isEditing = editingId === task.id;

            if (isEditing) {
              return (
                <div
                  key={task.id}
                  className="rounded-lg border border-[#6366F1] bg-[#121520] p-4 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="rounded border border-[#23283B] bg-[#0D0F17] px-3 py-1.5 text-[13px] text-[#F4F5F8]"
                    />
                    <input
                      type="date"
                      value={editDateKey}
                      onChange={(e) => setEditDateKey(e.target.value)}
                      className="rounded border border-[#23283B] bg-[#0D0F17] px-3 py-1.5 text-[12.5px] text-[#F4F5F8]"
                    />
                  </div>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder={t.calendar.todo.notesPlaceholder}
                    className="w-full rounded border border-[#23283B] bg-[#0D0F17] px-3 py-1.5 text-[12.5px] text-[#C5CBDC]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                        className="rounded border border-[#23283B] bg-[#0D0F17] px-2 py-1 text-[12px] text-[#F4F5F8]"
                      >
                        <option value="HIGH">{t.taskPriority.HIGH}</option>
                        <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
                        <option value="LOW">{t.taskPriority.LOW}</option>
                      </select>
                      <select
                        value={editReminder}
                        onChange={(e) => setEditReminder(e.target.value)}
                        className="rounded border border-[#23283B] bg-[#0D0F17] px-2 py-1 text-[12px] text-[#F4F5F8]"
                      >
                        <option value="1">{t.calendar.todo.reminderOpt1}</option>
                        <option value="0">{t.calendar.todo.reminderOpt0}</option>
                        <option value="2">{t.calendar.todo.reminderOpt2}</option>
                        <option value="OFF">{t.calendar.todo.reminderOptOff}</option>
                      </select>
                      <select
                        value={editProjectId}
                        onChange={(e) => setEditProjectId(e.target.value)}
                        className="rounded border border-[#23283B] bg-[#0D0F17] px-2 py-1 text-[12px] text-[#C5CBDC]"
                      >
                        <option value="">{t.calendar.todo.noProject}</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void saveEdit(task.id)}
                        className="inline-flex items-center gap-1 rounded bg-[#6366F1] px-3 py-1 text-[12px] text-white cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isFa ? 'ذخیره' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded border border-[#23283B] px-2.5 py-1 text-[12px] text-[#8E95AD] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={task.id}
                className={`rounded-lg border bg-[#121520] p-3.5 flex items-start justify-between gap-3 transition-colors ${
                  isOverdue ? 'border-rose-500/40' : 'border-[#23283B]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => void onUpdateTask(task.id, { completed: !task.completed })}
                    aria-label={task.title}
                    className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      task.completed
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-[#313852] hover:border-[#6366F1]'
                    }`}
                  >
                    {task.completed && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={`text-[13.5px] font-medium ${
                          task.completed ? 'line-through text-[#6B728E]' : 'text-[#F4F5F8]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${PRIO_COLOR[task.priority]}`}
                      >
                        {t.taskPriority[task.priority]}
                      </span>
                      {isOverdue && (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-rose-400">
                          {isFa ? 'عقب‌افتاده' : 'Overdue'}
                        </span>
                      )}
                    </div>

                    {task.notes && <p className="text-[12px] text-[#8E95AD]">{task.notes}</p>}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#6B728E]">
                      <span title={formatLocalizedFullDate(task.dateKey, lang)}>
                        {formatLocalizedShortDate(task.dateKey, lang)}
                      </span>
                      {task.reminderDaysBefore !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Bell className="h-3 w-3" />
                          <span>
                            {task.reminderDaysBefore === 0
                              ? t.calendar.todo.reminderOpt0
                              : task.reminderDaysBefore === 1
                                ? t.calendar.todo.reminderOpt1
                                : t.calendar.todo.reminderOpt2}
                          </span>
                        </span>
                      )}
                      {task.projectId && task.projectTitle && (
                        <Link
                          to={`/projects/${task.projectId}`}
                          className="text-[#818CF8] hover:underline truncate max-w-[200px]"
                        >
                          {task.projectTitle}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(task)}
                    aria-label="Edit task"
                    className="rounded p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task.id)}
                    aria-label="Delete task"
                    className="rounded p-1.5 text-[#8E95AD] hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
