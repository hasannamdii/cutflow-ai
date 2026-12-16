import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import {
  dateKeyFromDate,
  type DailyTaskDTO,
  type ProjectDTO,
  type TaskPriority,
} from '../types';
import { useToast } from '../components/ToastProvider';

interface SubtaskItem {
  id: string;
  text: string;
  done: boolean;
}

const SUBTASKS_STORAGE_KEY = 'cutflow_subtasks_v1';

function readAllSubtasks(): Record<string, SubtaskItem[]> {
  try {
    const raw = window.localStorage.getItem(SUBTASKS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, SubtaskItem[]>;
  } catch {
    // ignore
  }
  return {};
}

function writeAllSubtasks(map: Record<string, SubtaskItem[]>): void {
  try {
    window.localStorage.setItem(SUBTASKS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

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
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('MEDIUM');
  const [quickProjectId, setQuickProjectId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [subtasksMap, setSubtasksMap] = useState<Record<string, SubtaskItem[]>>(readAllSubtasks);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    writeAllSubtasks(subtasksMap);
  }, [subtasksMap]);

  const sortedTasks = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return a.dateKey.localeCompare(b.dateKey);
      }),
    [tasks]
  );

  const completedCount = tasks.filter((x) => x.completed).length;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSubmitting(true);
    try {
      const created = await onCreateTask({
        dateKey: todayKey,
        title: quickTitle.trim(),
        notes: '',
        priority: quickPriority,
        reminderDaysBefore: 1,
        projectId: quickProjectId || null,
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

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddSubtask = (taskId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (subtaskDrafts[taskId] ?? '').trim();
    if (!text) return;
    const item: SubtaskItem = {
      id: `sub_${Date.now().toString(36)}`,
      text,
      done: false,
    };
    setSubtasksMap((prev) => ({
      ...prev,
      [taskId]: [...(prev[taskId] ?? []), item],
    }));
    setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }));
  };

  const toggleSubtask = (taskId: string, subId: string) => {
    setSubtasksMap((prev) => {
      const list = (prev[taskId] ?? []).map((s) =>
        s.id === subId ? { ...s, done: !s.done } : s
      );
      return { ...prev, [taskId]: list };
    });
  };

  const collapseAll = () => setExpandedIds(new Set());

  return (
    <div className="space-y-4">
      {/* Summary & Collapse All Bar */}
      <div className="flex items-center justify-between px-1">
        <span className="font-mono text-[11.5px] text-[#818CF8] tabular-nums">
          {isFa
            ? `${toLocalizedDigits(completedCount, lang)} از ${toLocalizedDigits(tasks.length, lang)} کار انجام شده`
            : `${completedCount} OF ${tasks.length} TASKS DONE`}
        </span>
        {expandedIds.size > 0 && (
          <button
            type="button"
            onClick={collapseAll}
            className="rounded-full cf-glass px-3 py-1 text-[11.5px] font-semibold text-[#818CF8] cursor-pointer"
          >
            {isFa ? 'بستن همه' : 'Collapse All'}
          </button>
        )}
      </div>

      {/* Quick Add Main Task (Apple iOS Pill Bar) */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl cf-glass p-2 ps-4 space-y-2"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={isFa ? 'کار جدید تدوین بنویسید...' : 'New edit task...'}
            className="flex-1 bg-transparent border-0 p-0 text-[14px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !quickTitle.trim()}
            aria-label={isFa ? 'افزودن کار' : 'Add task'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-45 text-white shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 pb-1">
          <select
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
            className="rounded-full border border-[#23283B] bg-[#0D0F17] px-2.5 py-1 text-[11px] font-medium text-[#C5CBDC]"
          >
            <option value="HIGH">{t.taskPriority.HIGH}</option>
            <option value="MEDIUM">{t.taskPriority.MEDIUM}</option>
            <option value="LOW">{t.taskPriority.LOW}</option>
          </select>

          <select
            value={quickProjectId}
            onChange={(e) => setQuickProjectId(e.target.value)}
            className="flex-1 min-w-0 rounded-full border border-[#23283B] bg-[#0D0F17] px-2.5 py-1 text-[11px] font-medium text-[#C5CBDC] truncate"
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
            const subs = subtasksMap[task.id] ?? [];
            const subDone = subs.filter((s) => s.done).length;
            const pct =
              subs.length > 0
                ? Math.round((subDone / subs.length) * 100)
                : task.completed
                  ? 100
                  : 0;
            const isExpanded = expandedIds.has(task.id);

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
                    onClick={() => void onUpdateTask(task.id, { completed: !task.completed })}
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
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleExpand(task.id)}
                          aria-label="Toggle subtasks"
                          className={`p-1 rounded-full text-[#8E95AD] hover:bg-[#181C2B] transition-transform cursor-pointer ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTask(task.id)}
                          aria-label="Delete task"
                          className="p-1 rounded-full text-[#8E95AD] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-[#818CF8] tabular-nums">
                        {formatLocalizedShortDate(task.dateKey, lang)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          task.priority === 'HIGH'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-[#181C2B] text-[#8E95AD]'
                        }`}
                      >
                        {t.taskPriority[task.priority]}
                      </span>
                      {subs.length > 0 && (
                        <span className="text-[#8E95AD] tabular-nums">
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

                    <div className="w-full h-1 rounded-full bg-[#181C2B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6366F1] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Expandable Subtasks Panel */}
                {isExpanded && (
                  <div className="ps-9 space-y-2 border-t border-[#23283B]/60 pt-3">
                    {task.notes && <p className="text-[12px] text-[#8E95AD]">{task.notes}</p>}

                    {subs.map((sub) => (
                      <label
                        key={sub.id}
                        className="flex items-center gap-2.5 py-1 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={sub.done}
                          onChange={() => toggleSubtask(task.id, sub.id)}
                          className="h-4 w-4 rounded-full accent-[#6366F1]"
                        />
                        <span
                          className={`text-[13px] ${
                            sub.done ? 'line-through text-[#8E95AD]' : 'text-[#F4F5F8]'
                          }`}
                        >
                          {sub.text}
                        </span>
                      </label>
                    ))}

                    <form
                      onSubmit={(e) => handleAddSubtask(task.id, e)}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={subtaskDrafts[task.id] ?? ''}
                        onChange={(e) =>
                          setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        placeholder={isFa ? '+ افزودن زیرمورد...' : '+ Add subtask...'}
                        className="flex-1 bg-transparent border-0 p-0 py-1 text-[13px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="text-[12px] font-semibold text-[#818CF8] px-2.5 py-1 rounded-full hover:bg-[#181C2B] cursor-pointer"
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
