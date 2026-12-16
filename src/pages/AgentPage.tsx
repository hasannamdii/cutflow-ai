import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, CheckCircle2, FolderPlus, Loader2, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import {
  dateKeyFromDate,
  type AgentAction,
  type AspectRatio,
  type DailyTaskDTO,
  type ProjectDTO,
  type ProjectPriority,
  type TaskPriority,
  type VideoType,
} from '../types';
import { useToast } from '../components/ToastProvider';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AgentAction[];
  createdTasks?: DailyTaskDTO[];
  createdProjects?: ProjectDTO[];
  appliedPlan?: boolean;
}

interface AgentPageProps {
  onCreateTask: (payload: {
    dateKey: string;
    title: string;
    notes?: string;
    priority: TaskPriority;
    reminderDaysBefore: number | null;
    projectId: string | null;
  }) => Promise<DailyTaskDTO>;
  onCreateProject: (values: {
    title: string;
    clientName: string;
    clientContact: string;
    status: 'NEW_REQUEST';
    priority: ProjectPriority;
    deadline: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    rawFootageLink: string;
    briefSummary: string;
    revisionNotes: string;
  }) => Promise<ProjectDTO>;
}

export function AgentPage({ onCreateTask, onCreateProject }: AgentPageProps) {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const isFa = lang === 'fa';

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: isFa
        ? 'سلام! هر کاری دارید به زبان ساده بگویید تا انجام دهم؛ مثلاً بگو «یه تسک بزن برای فردا خروجی ریلز» یا مشخصات یک پروژه جدید را بنویس تا خودش در بخش پروژه‌ها ثبت کند.'
        : 'Hi! Tell me what to do in plain language — e.g. "Add a task for tomorrow to export the Reels cut" or paste a client brief to create a new project automatically.',
    },
  ]);

  const quickPrompts = isFa
    ? [
        'یه تسک بزن برای فردا تدوین ریلز و خروجی ۹:۱۶',
        'یه پروژه جدید برای برند نوین با ددلاین ۳ روز دیگه ریلز ۹:۱۶ بساز',
        'برنامه تدوین امروز رو برام بچین',
      ]
    : [
        'Add a task for tomorrow: Color grade & export 9:16 master',
        'Create a new Reels 9:16 project for Nike due in 3 days',
        'Plan my edit schedule for today',
      ];

  const handleSend = async (rawText?: string) => {
    const prompt = (rawText ?? input).trim();
    if (!prompt || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput('');
    setSending(true);

    try {
      const resp = await api.runAgentCommand(prompt, lang);

      const createdTasks: DailyTaskDTO[] = [];
      const createdProjects: ProjectDTO[] = [];

      for (const act of resp.actions) {
        if (act.type === 'CREATE_TASK') {
          const t = await onCreateTask({
            dateKey: act.dateKey,
            title: act.title,
            notes: act.notes ?? '',
            priority: act.priority,
            reminderDaysBefore: 1,
            projectId: act.projectId ?? null,
          });
          createdTasks.push(t);
        } else if (act.type === 'CREATE_PROJECT') {
          const p = await onCreateProject({
            title: act.title,
            clientName: act.clientName,
            clientContact: '',
            status: 'NEW_REQUEST',
            priority: act.priority,
            deadline: act.deadline,
            videoType: act.videoType,
            aspectRatio: act.aspectRatio,
            rawFootageLink: act.rawFootageLink ?? '',
            briefSummary: act.briefSummary ?? '',
            revisionNotes: '',
          });
          createdProjects.push(p);
        }
      }

      if (createdTasks.length > 0) {
        notify(
          isFa
            ? `${createdTasks.length} تسک توسط هوش مصنوعی ثبت شد`
            : `AI Agent added ${createdTasks.length} task(s)`
        );
      }
      if (createdProjects.length > 0) {
        notify(
          isFa
            ? `پروژه «${createdProjects[0].title}» ساخته شد`
            : `AI Agent created project "${createdProjects[0].title}"`
        );
      }

      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: resp.reply,
        actions: resp.actions,
        createdTasks,
        createdProjects,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const msg = (err as Error).message;
      notify(msg, 'error');
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: isFa ? `خطا در ارتباط با هوش مصنوعی: ${msg}` : `Agent error: ${msg}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const applySchedulePlan = async (
    msgId: string,
    blocks: Array<{ label: string; timeRange: string; priority?: TaskPriority }>
  ) => {
    const todayKey = dateKeyFromDate(new Date());
    try {
      for (const b of blocks) {
        await onCreateTask({
          dateKey: todayKey,
          title: `${b.label} (${b.timeRange})`,
          notes: '',
          priority: b.priority ?? 'MEDIUM',
          reminderDaysBefore: 0,
          projectId: null,
        });
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, appliedPlan: true } : m))
      );
      notify(
        isFa
          ? 'تمام بلاک‌های برنامه به To-Do List امروز اضافه شد'
          : 'All plan blocks added to today’s To-Do List'
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Quick Assist Pills */}
      <section className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            type="button"
            onClick={() => void handleSend(qp)}
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-full cf-glass px-3.5 py-1.5 text-[12px] font-semibold text-[#818CF8] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{qp}</span>
          </button>
        ))}
      </section>

      {/* Chat Thread */}
      <section className="space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-2.5 ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[86%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#6366F1] text-white shadow-sm'
                  : 'cf-glass text-[#F4F5F8]'
              }`}
            >
              {msg.text}
            </div>

            {/* Created Task Cards */}
            {msg.createdTasks?.map((tk) => (
              <div
                key={tk.id}
                className="w-full rounded-2xl cf-glass p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#F4F5F8] truncate">
                      {tk.title}
                    </p>
                    <p className="text-[11.5px] font-mono text-[#8E95AD]">{tk.dateKey}</p>
                  </div>
                </div>
                <Link
                  to="/todos"
                  className="rounded-full bg-[#6366F1]/15 px-3 py-1 text-[11.5px] font-semibold text-[#818CF8] shrink-0"
                >
                  {isFa ? 'مشاهده' : 'View'}
                </Link>
              </div>
            ))}

            {/* Created Project Cards */}
            {msg.createdProjects?.map((proj) => (
              <div
                key={proj.id}
                className="w-full rounded-2xl cf-glass p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FolderPlus className="h-5 w-5 text-[#818CF8] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#F4F5F8] truncate">
                      {proj.title}
                    </p>
                    <p className="text-[11.5px] text-[#8E95AD] truncate">
                      {proj.clientName} • {proj.aspectRatio}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/projects/${proj.id}`}
                  className="rounded-full bg-[#6366F1] px-3 py-1 text-[11.5px] font-semibold text-white shrink-0"
                >
                  {isFa ? 'باز کردن' : 'Open'}
                </Link>
              </div>
            ))}

            {/* Proposed Schedule Plan Cards */}
            {msg.actions
              ?.filter((a) => a.type === 'SCHEDULE_PLAN')
              .map((plan, idx) => (
                <article
                  key={idx}
                  className="w-full rounded-2xl cf-glass p-4 space-y-3"
                >
                  <header className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                      {plan.title}
                    </h3>
                    <span className="font-mono text-[11.5px] text-[#818CF8] tabular-nums">
                      {plan.totalDuration}
                    </span>
                  </header>

                  <div className="divide-y divide-[#23283B]/60">
                    {plan.blocks.map((b, bIdx) => (
                      <div
                        key={bIdx}
                        className="py-2 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="text-[#F4F5F8]">{b.label}</span>
                        <span className="font-mono text-[11.5px] text-[#818CF8] tabular-nums shrink-0">
                          {b.timeRange}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={msg.appliedPlan}
                    onClick={() => void applySchedulePlan(msg.id, plan.blocks)}
                    className="w-full rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-55 py-2.5 text-[12.5px] font-semibold text-white transition-colors cursor-pointer"
                  >
                    {msg.appliedPlan
                      ? isFa
                        ? 'به برنامه امروز اضافه شد ✓'
                        : 'Applied to Schedule ✓'
                      : isFa
                        ? 'اعمال در برنامه و To-Do List'
                        : 'Apply to Schedule'}
                  </button>
                </article>
              ))}
          </div>
        ))}
      </section>

      {/* Frosted Floating Prompt Bar */}
      <div className="fixed bottom-24 inset-x-3 max-w-[496px] mx-auto z-30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-2 rounded-full cf-glass p-1.5 ps-4 shadow-lg"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isFa
                ? 'دستور خود را به دستیار هوش مصنوعی بگویید...'
                : 'Ask CutFlow Agent...'
            }
            className="flex-1 bg-transparent border-0 p-0 text-[13.5px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label={isFa ? 'ارسال' : 'Send'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-45 text-white shrink-0 transition-colors cursor-pointer"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
