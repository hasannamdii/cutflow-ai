import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Edit3, Plus, Trash2, X } from 'lucide-react';
import { LocalizedDateInput } from '../components/LocalizedDateInput';
import { useToast } from '../components/ToastProvider';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import { triggerHaptic } from '../lib/nativePlatform';
import {
  dateKeyFromDate,
  type DailyTaskDTO,
  type ProjectDTO,
  type SubtaskItemDTO,
  type TaskPriority,
} from '../types';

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
    subtasks?: SubtaskItemDTO[];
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
      subtasks: SubtaskItemDTO[];
    }>
  ) => Promise<DailyTaskDTO>;
  onDeleteTask: (id: string) => Promise<void>;
}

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

  const [quickTitle, setQuickTitle] = useState('');
  const [quickDateKey, setQuickDateKey] = useState(todayKey);
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('MEDIUM');
  const [quickReminder, setQuickReminder] = useState<string>('1');
  const [quickProjectId, setQuickProjectId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [filterMode, setFilterMode] = useState<'ALL' | 'ACTIVE' | 'DONE'>('ALL');

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Full inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDateKey, setEditDateKey] = useState(todayKey);
  const [editPriority, setEditPriority] = useState<TaskPriority>('MEDIUM');
  const [editReminder, setEditReminder] = useState<string>('1');
  const [editProjectId, setEditProjectId] = useState<string>('');

  const sortedTasks = useMemo(
    () =>
      tasks
        .filter((task) => {
          if (filterMode === 'ACTIVE') return !task.completed;
          if (filterMode === 'DONE') return task.completed;
          return true;
        })
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return a.dateKey.localeCompare(b.dateKey);
        }),
    [tasks, filterMode]
  );

  const completedCount = tasks.filter((x) => x.completed).length;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSubmitting(true);
    try {
      const created = await onCreateTask({
        dateKey: quickDateKey,
        title: quickTitle.trim(),
        notes: '',
        priority: quickPriority,
        reminderDaysBefore: quickReminder === 'OFF' ? null : Number(quickReminder),
        projectId: quickProjectId || null,
        subtasks: [],
      });
      setQuickTitle('');
      setExpandedIds((prev) => new Set(prev).add(created.id));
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
      notify(isFa ? 'کار ویرایش شد' : 'Task updated');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteWithUndo = async (task: DailyTaskDTO) => {
    setConfirmDeleteId(null);
    try {
      await onDeleteTask(task.id);
      notify(
        isFa ? `کار «${task.title}» حذف شد` : `Deleted "${task.title}"`,
        'info',
        {
          label: isFa ? 'واگرد' : 'Undo',
          onClick: async () => {
            await onCreateTask({
              dateKey: task.dateKey,
              title: task.title,
              notes: task.notes,
              priority: task.priority,
              reminderDaysBefore: task.reminderDaysBefore,
              projectId: task.projectId,
              subtasks: task.subtasks ?? [],
            });
          },
        }
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddSubtask = async (task: DailyTaskDTO, e: React.FormEvent) => {
    e.preventDefault();
    const text = (subtaskDrafts[task.id] ?? '').trim();
    if (!text) return;
    const nextSubs: SubtaskItemDTO[] = [
      ...(task.subtasks ?? []),
      { id: `sub_${Date.now().toString(36)}`, text, done: false },
    ];
    try {
      await onUpdateTask(task.id, { subtasks: nextSubs });
      setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const toggleSubtask = async (task: DailyTaskDTO, subId: string) => {
    void triggerHaptic('light');
    const nextSubs = (task.subtasks ?? []).map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    try {
      await onUpdateTask(task.id, { subtasks: nextSubs });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const deleteSubtask = async (task: DailyTaskDTO, subId: string) => {
    const nextSubs = (task.subtasks ?? []).filter((s) => s.id !== subId);
    try {
      await onUpdateTask(task.id, { subtasks: nextSubs });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const collapseAll = () => setExpandedIds(new Set());

  return (
    <div className="space-y-4">
      {/* Summary & Collapse All Bar */}
      <div className="flex items-center justify-between px-1">
        <span className="font-mono text-[12px] text-[#818CF8] tabular-nums">
          {isFa
            ? `${toLocalizedDigits(completedCount, lang)} از ${toLocalizedDigits(tasks.length, lang)} کار انجام شده`
            : `${completedCount} OF ${tasks.length} TASKS DONE`}
        </span>
        {expandedIds.size > 0 && (
          <button
            type="button"
            onClick={collapseAll}
            className="rounded-full cf-glass px-3 min-h-[34px] text-[12px] font-semibold text-[#818CF8] cursor-pointer"
          >
            {isFa ? 'بستن همه' : 'Collapse All'}
          </button>
        )}
      </div>

      {/* Add Task Form (any date, priority, reminder, project) */}
      <form onSubmit={handleQuickAdd} className="rounded-2xl cf-glass p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={isFa ? 'کار جدید تدوین بنویسید...' : 'New edit task...'}
            className="flex-1 bg-transparent border-0 p-1 text-[14px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none min-h-[40px]"
          />
          <button
            type="submit"
            disabled={submitting || !quickTitle.trim()}
            aria-label={isFa ? 'افزودن کار' : 'Add task'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-45 text-white shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        <LocalizedDateInput
          value={quickDateKey}
          onChange={setQuickDateKey}
          ariaLabel={isFa ? 'تاریخ کار' : 'Task date'}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t.calendar.todo.priorityLabel}
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
            className="rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 py-1.5 text-[12px] font-medium text-[#C5CBDC] min-h-[36px]"
          >
            <option value="HIGH">{t.taskPriority.HIGH}</option>
            <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
            <option value="LOW">{t.taskPriority.LOW}</option>
          </select>

          <select
            aria-label={t.calendar.todo.reminderLabel}
            value={quickReminder}
            onChange={(e) => setQuickReminder(e.target.value)}
            className="rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 py-1.5 text-[12px] font-medium text-[#C5CBDC] min-h-[36px]"
          >
            <option value="1">{t.calendar.todo.reminderOpt1}</option>
            <option value="0">{t.calendar.todo.reminderOpt0}</option>
            <option value="2">{t.calendar.todo.reminderOpt2}</option>
            <option value="OFF">{t.calendar.todo.reminderOptOff}</option>
          </select>

          <select
            aria-label={t.calendar.todo.projectLabel}
            value={quickProjectId}
            onChange={(e) => setQuickProjectId(e.target.value)}
            className="flex-1 min-w-[140px] rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 py-1.5 text-[12px] font-medium text-[#C5CBDC] truncate min-h-[36px]"
          >
            <option value="">{t.calendar.todo.noProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </form>

      {/* Filter Pills */}
      <div className="grid grid-cols-3 rounded-full cf-glass p-1">
        {(
          [
            { id: 'ALL', label: isFa ? 'همه' : 'All' },
            { id: 'ACTIVE', label: isFa ? 'انجام‌نشده' : 'Active' },
            { id: 'DONE', label: isFa ? 'انجام‌شده' : 'Done' },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setFilterMode(pill.id)}
            className={`rounded-full py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
              filterMode === pill.id
                ? 'bg-[#6366F1] text-white cf-on-accent'
                : 'text-[#8E95AD] hover:text-[#F4F5F8]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Main Tasks Stack */}
      {loading ? (
        <div className="h-36 rounded-2xl cf-glass animate-pulse" />
      ) : sortedTasks.length === 0 ? (
        <div className="rounded-2xl cf-glass p-8 text-center text-[13.5px] text-[#8E95AD]">
          {isFa ? 'هیچ کاری ثبت نشده است.' : 'No tasks yet. Add your first edit task above.'}
        </div>
      ) : (
        <section className="space-y-3">
          {sortedTasks.map((task) => {
            const subs = task.subtasks ?? [];
            const subDone = subs.filter((s) => s.done).length;
            const pct =
              subs.length > 0
                ? Math.round((subDone / subs.length) * 100)
                : task.completed
                  ? 100
                  : 0;
            const isExpanded = expandedIds.has(task.id);
            const isEditing = editingId === task.id;

            if (isEditing) {
              return (
                <div key={task.id} className="rounded-2xl cf-glass p-4 space-y-3 border-[#6366F1]">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 py-2 text-[14px] text-[#F4F5F8] min-h-[40px]"
                  />
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder={t.calendar.todo.notesPlaceholder}
                    className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3 py-2 text-[13px] text-[#C5CBDC] min-h-[38px]"
                  />
                  <LocalizedDateInput value={editDateKey} onChange={setEditDateKey} />
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                      className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2.5 py-1.5 text-[12px] text-[#F4F5F8]"
                    >
                      <option value="HIGH">{t.taskPriority.HIGH}</option>
                      <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
                      <option value="LOW">{t.taskPriority.LOW}</option>
                    </select>
                    <select
                      value={editReminder}
                      onChange={(e) => setEditReminder(e.target.value)}
                      className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2.5 py-1.5 text-[12px] text-[#F4F5F8]"
                    >
                      <option value="1">{t.calendar.todo.reminderOpt1}</option>
                      <option value="0">{t.calendar.todo.reminderOpt0}</option>
                      <option value="2">{t.calendar.todo.reminderOpt2}</option>
                      <option value="OFF">{t.calendar.todo.reminderOptOff}</option>
                    </select>
                    <select
                      value={editProjectId}
                      onChange={(e) => setEditProjectId(e.target.value)}
                      className="flex-1 min-w-[120px] rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-2.5 py-1.5 text-[12px] text-[#C5CBDC]"
                    >
                      <option value="">{t.calendar.todo.noProject}</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--cf-border)] px-3.5 py-1.5 text-[12px] text-[#8E95AD] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isFa ? 'لغو' : 'Cancel'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveEdit(task.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#6366F1] px-4 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isFa ? 'ذخیره' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <article
                key={task.id}
                className={`rounded-2xl cf-glass p-4 space-y-3 transition-all ${
                  task.completed ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      void onUpdateTask(task.id, { completed: !task.completed });
                    }}
                    aria-label={task.title}
                    className={`mt-0.5 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      task.completed
                        ? 'bg-[#6366F1] border-[#6366F1] text-white'
                        : 'border-[#434655] hover:border-[#6366F1]'
                    }`}
                  >
                    {task.completed && <Check className="h-3.5 w-3.5" />}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2
                        className={`font-display text-[15px] font-semibold ${
                          task.completed ? 'line-through text-[#8E95AD]' : 'text-[#F4F5F8]'
                        }`}
                      >
                        {task.title}
                      </h2>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(task)}
                          aria-label={isFa ? 'ویرایش کار' : 'Edit task'}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full text-[#8E95AD] hover:bg-[var(--cf-surface-high)] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpand(task.id)}
                          aria-label="Toggle subtasks"
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-[#8E95AD] hover:bg-[var(--cf-surface-high)] transition-transform cursor-pointer ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                        {confirmDeleteId === task.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteWithUndo(task)}
                              className="rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-300 cursor-pointer"
                            >
                              {isFa ? 'تأیید حذف' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full bg-[var(--cf-surface-high)] px-2 py-1 text-[11px] text-[#8E95AD] cursor-pointer"
                            >
                              {isFa ? 'لغو' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(task.id)}
                            aria-label="Delete task"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-[#8E95AD] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-mono text-[#818CF8] tabular-nums">
                        {formatLocalizedShortDate(task.dateKey, lang)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          task.priority === 'HIGH'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-[var(--cf-surface-high)] text-[#8E95AD]'
                        }`}
                      >
                        {t.taskPriority[task.priority]}
                      </span>
                      {subs.length > 0 && (
                        <span className="text-[#8E95AD] tabular-nums text-[11.5px]">
                          {isFa
                            ? `${toLocalizedDigits(subDone, lang)}/${toLocalizedDigits(subs.length, lang)} زیرمورد`
                            : `${subDone}/${subs.length} subtasks`}
                        </span>
                      )}
                      {task.projectId && task.projectTitle && (
                        <Link
                          to={`/projects/${task.projectId}`}
                          className="text-[#818CF8] hover:underline truncate max-w-[160px]"
                        >
                          {task.projectTitle}
                        </Link>
                      )}
                    </div>

                    <div className="w-full h-1 rounded-full bg-[var(--cf-surface-high)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6366F1] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Expandable Subtasks Panel (stored inside task.subtasks) */}
                {isExpanded && (
                  <div className="ps-9 space-y-2 border-t border-[var(--cf-border)] pt-3">
                    {task.notes && <p className="text-[12.5px] text-[#8E95AD]">{task.notes}</p>}

                    {subs.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 py-1.5 min-h-[36px]"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={sub.done}
                            onChange={() => void toggleSubtask(task, sub.id)}
                            className="h-4 w-4 rounded-full accent-[#6366F1] shrink-0"
                          />
                          <span
                            className={`text-[13px] truncate ${
                              sub.done ? 'line-through text-[#8E95AD]' : 'text-[#F4F5F8]'
                            }`}
                          >
                            {sub.text}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => void deleteSubtask(task, sub.id)}
                          aria-label={isFa ? 'حذف زیرمورد' : 'Delete subtask'}
                          className="inline-flex items-center justify-center w-7 h-7 rounded-full text-[#8E95AD] hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => void handleAddSubtask(task, e)}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={subtaskDrafts[task.id] ?? ''}
                        onChange={(e) =>
                          setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        placeholder={isFa ? '+ افزودن زیرمورد...' : '+ Add subtask...'}
                        className="flex-1 bg-transparent border-0 p-0 py-1.5 text-[13px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none min-h-[36px]"
                      />
                      <button
                        type="submit"
                        className="text-[12px] font-semibold text-[#818CF8] px-3 py-1.5 rounded-full hover:bg-[var(--cf-surface-high)] cursor-pointer"
                      >
                        {isFa ? 'افزودن' : 'Add'}
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
