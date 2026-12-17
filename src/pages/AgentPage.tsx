import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  CheckCircle2,
  Flag,
  FolderPlus,
  Loader2,
  Mic,
  MicOff,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useToast } from '../components/ToastProvider';
import { getProviderMeta, readAiSettings } from '../lib/aiSettings';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import { triggerHaptic } from '../lib/nativePlatform';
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

const AI_CONSENT_KEY = 'cutflow_ai_consent_v1';
const AGENT_HISTORY_KEY = 'cutflow_agent_history_v1';

function readAiConsent(): boolean {
  try {
    return window.localStorage.getItem(AI_CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

function getWelcomeMessage(isFa: boolean): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    text: isFa
      ? 'سلام! هر کاری دارید به زبان ساده بگویید. پیشنهادهای ساخت تسک یا پروژه اول به شما نمایش داده می‌شوند و فقط با تأیید شما ثبت خواهند شد.'
      : 'Hi! Tell me what to schedule or draft. Proposed tasks and projects are shown for your confirmation before anything is saved.',
  };
}

function loadSavedHistory(isFa: boolean): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(AGENT_HISTORY_KEY);
    if (!raw) return [getWelcomeMessage(isFa)];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(-30);
    }
  } catch {
    // ignore storage errors
  }
  return [getWelcomeMessage(isFa)];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AgentAction[];
  confirmedIndices?: Record<number, 'saved' | 'dismissed'>;
  createdTasks?: Record<number, DailyTaskDTO>;
  createdProjects?: Record<number, ProjectDTO>;
  reported?: boolean;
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

  const [consented, setConsented] = useState<boolean>(readAiConsent);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadSavedHistory(isFa));
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const supportsVoice =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  useEffect(() => {
    try {
      window.localStorage.setItem(AGENT_HISTORY_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? getWelcomeMessage(isFa) : m))
    );
  }, [isFa]);

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      notify(
        isFa ? 'ورودی صوتی در این مرورگر پشتیبانی نمی‌شود.' : 'Voice input is not supported in this browser.',
        'info'
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = isFa ? 'fa-IR' : 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const [aiCfg, setAiCfg] = useState(() => readAiSettings());
  const providerMeta = getProviderMeta(aiCfg.provider);

  useEffect(() => {
    const syncCfg = () => setAiCfg(readAiSettings());
    window.addEventListener('cutflow-ai-settings-changed', syncCfg);
    return () => window.removeEventListener('cutflow-ai-settings-changed', syncCfg);
  }, []);

  useEffect(() => {
    if (searchParams.get('prompt') === 'optimize') {
      setInput(
        isFa
          ? 'برنامه تداخل ۴۸ ساعته پروژه‌ها را بهینه‌سازی کن و زمان‌بندی جدید بده'
          : 'Optimize my overlapping 48h project deadlines and propose a schedule'
      );
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, isFa]);

  const quickPrompts = isFa
    ? [
        'یه تسک بزن برای فردا تدوین ریلز و خروجی ۹:۱۶',
        'یه پروژه جدید برای برند سحاب با ددلاین ۳ روز دیگه ریلز ۹:۱۶ بساز',
        'برنامه تدوین امروز رو برام بچین',
      ]
    : [
        'Add a task for tomorrow: Color grade & export 9:16 master',
        'Create a new Reels 9:16 project for Studio Nova due in 3 days',
        'Plan my edit schedule for today',
      ];

  const grantConsent = () => {
    try {
      window.localStorage.setItem(AI_CONSENT_KEY, 'granted');
    } catch {
      // ignore
    }
    setConsented(true);
  };

  const handleSend = async (rawText?: string) => {
    const prompt = (rawText ?? input).trim();
    if (!prompt || sending || !consented) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput('');
    setSending(true);

    try {
      const recentTurns = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text.slice(0, 1500) }));
      const resp = await api.runAgentCommand(prompt, lang, recentTurns);
      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: resp.reply,
        actions: resp.actions,
        confirmedIndices: {},
        createdTasks: {},
        createdProjects: {},
      };
      setMessages((prev) => [...prev, aiMsg]);
      void triggerHaptic('success');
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

  const confirmAction = async (msgId: string, idx: number, action: AgentAction) => {
    try {
      if (action.type === 'CREATE_TASK') {
        const created = await onCreateTask({
          dateKey: action.dateKey,
          title: action.title,
          notes: action.notes ?? '',
          priority: action.priority,
          reminderDaysBefore: 1,
          projectId: action.projectId ?? null,
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  confirmedIndices: { ...m.confirmedIndices, [idx]: 'saved' },
                  createdTasks: { ...m.createdTasks, [idx]: created },
                }
              : m
          )
        );
        notify(isFa ? 'تسک ثبت شد' : 'Task saved');
      } else if (action.type === 'CREATE_PROJECT') {
        const created = await onCreateProject({
          title: action.title,
          clientName: action.clientName,
          clientContact: '',
          status: 'NEW_REQUEST',
          priority: action.priority,
          deadline: action.deadline,
          videoType: action.videoType,
          aspectRatio: action.aspectRatio,
          rawFootageLink: action.rawFootageLink ?? '',
          briefSummary: action.briefSummary ?? '',
          revisionNotes: '',
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  confirmedIndices: { ...m.confirmedIndices, [idx]: 'saved' },
                  createdProjects: { ...m.createdProjects, [idx]: created },
                }
              : m
          )
        );
        notify(isFa ? 'پروژه ثبت شد' : 'Project saved');
      } else if (action.type === 'SCHEDULE_PLAN') {
        const todayKey = dateKeyFromDate(new Date());
        for (const b of action.blocks) {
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
          prev.map((m) =>
            m.id === msgId
              ? { ...m, confirmedIndices: { ...m.confirmedIndices, [idx]: 'saved' } }
              : m
          )
        );
        notify(isFa ? 'برنامه به لیست کارهای امروز اضافه شد' : 'Schedule applied to To-Do List');
      }
      void triggerHaptic('success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const dismissAction = (msgId: string, idx: number) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, confirmedIndices: { ...m.confirmedIndices, [idx]: 'dismissed' } }
          : m
      )
    );
  };

  const reportMessage = (msgId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reported: true } : m)));
    notify(
      isFa
        ? 'گزارش پاسخ AI ثبت شد. این بازخورد به بهبود کیفیت کمک می‌کند.'
        : 'AI response reported. Thank you for the feedback.',
      'info'
    );
  };

  if (!consented) {
    return (
      <div className="rounded-3xl cf-glass p-6 space-y-4 mt-4">
        <div className="flex items-center gap-2.5 text-[#818CF8]">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <h2 className="font-display text-[17px] font-bold text-[#F4F5F8]">
            {isFa ? 'رضایت ارسال داده به هوش مصنوعی' : 'AI Data Processing Consent'}
          </h2>
        </div>
        <p className="text-[13.5px] text-[#C5CBDC] leading-relaxed">
          {isFa
            ? `برای استفاده از دستیار هوشمند، متن دستورات شما به سرویس انتخابی (${providerMeta.labelFa}) ارسال می‌شود. هیچ تسک یا پروژه‌ای بدون تأیید شما ساخته نمی‌شود و هر زمان می‌توانید این اجازه را از بخش تنظیمات لغو کنید.`
            : `When you use the AI Agent, your prompt is sent to your selected provider (${providerMeta.label}). No task or project is saved without your confirmation, and you can disable AI anytime in Settings.`}
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={grantConsent}
            className="flex-1 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] min-h-[44px] text-[13.5px] font-semibold text-white cursor-pointer"
          >
            {isFa ? 'موافقم و ادامه می‌دهم' : 'Allow & Continue'}
          </button>
          <Link
            to="/todos"
            className="flex-1 inline-flex items-center justify-center rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] min-h-[44px] text-[13px] font-semibold text-[#F4F5F8]"
          >
            {isFa ? 'ادامه بدون هوش مصنوعی' : 'Use App Without AI'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-16">
      {!aiCfg.apiKey.trim() && (
        <div className="rounded-2xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3.5 py-2 text-[12px] text-[#8E95AD]">
          {isFa
            ? 'حالت هوشمند آفلاین فعال است — برای استفاده از مدل‌های ابری، کلید API خود را در تنظیمات وارد کنید.'
            : 'Local Smart Assistant active — add an API key in Settings anytime for cloud LLM responses.'}
        </div>
      )}
      {/* Quick Assist Pills + Clear History */}
      <section className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {messages.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setMessages([getWelcomeMessage(isFa)]);
              try {
                window.localStorage.removeItem(AGENT_HISTORY_KEY);
              } catch {
                // ignore
              }
            }}
            aria-label={isFa ? 'پاک کردن تاریخچه گفتگو' : 'Clear chat history'}
            title={isFa ? 'پاک کردن گفتگو' : 'Clear chat'}
            className="inline-flex items-center justify-center rounded-full cf-glass px-3 min-h-[38px] text-[12px] font-semibold text-[#8E95AD] hover:text-rose-400 shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            type="button"
            onClick={() => void handleSend(qp)}
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-full cf-glass px-3.5 min-h-[38px] text-[12px] font-semibold text-[#818CF8] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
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
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#6366F1] text-white shadow-sm'
                  : 'cf-glass text-[#F4F5F8]'
              }`}
            >
              <p>{msg.text}</p>
              {msg.role === 'assistant' && msg.id !== 'welcome' && (
                <div className="mt-2 pt-2 border-t border-[var(--cf-border)] flex justify-end">
                  <button
                    type="button"
                    disabled={msg.reported}
                    onClick={() => reportMessage(msg.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#8E95AD] hover:text-rose-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Flag className="h-3 w-3" />
                    <span>
                      {msg.reported
                        ? isFa
                          ? 'گزارش شد'
                          : 'Reported'
                        : isFa
                          ? 'گزارش پاسخ AI'
                          : 'Report AI response'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Proposed Actions — ALWAYS wait for explicit confirmation */}
            {msg.actions?.map((act, idx) => {
              const status = msg.confirmedIndices?.[idx];
              const createdTask = msg.createdTasks?.[idx];
              const createdProject = msg.createdProjects?.[idx];

              if (status === 'dismissed') return null;

              if (act.type === 'CREATE_TASK') {
                return (
                  <div key={idx} className="w-full rounded-2xl cf-glass p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="h-5 w-5 text-[#818CF8] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#818CF8]">
                            {isFa ? 'پیشنهاد ثبت تسک' : 'PROPOSED TASK'}
                          </p>
                          <p className="text-[14px] font-semibold text-[#F4F5F8] truncate">
                            {act.title}
                          </p>
                          <p className="text-[12px] font-mono text-[#8E95AD]">
                            {act.dateKey} • {act.priority}
                          </p>
                        </div>
                      </div>
                    </div>

                    {status === 'saved' && createdTask ? (
                      <Link
                        to="/todos"
                        className="inline-flex items-center justify-center w-full rounded-full bg-emerald-500/20 text-emerald-400 py-2 text-[12.5px] font-semibold"
                      >
                        {isFa ? 'ثبت شد — مشاهده در To-Do List' : 'Saved — View in To-Do List'}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void confirmAction(msg.id, idx, act)}
                          className="flex-1 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] min-h-[40px] text-[12.5px] font-semibold text-white cursor-pointer"
                        >
                          {isFa ? 'تأیید و ثبت تسک' : 'Confirm & Add Task'}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissAction(msg.id, idx)}
                          className="rounded-full border border-[var(--cf-border)] px-4 min-h-[40px] text-[12.5px] text-[#8E95AD] cursor-pointer"
                        >
                          {isFa ? 'لغو' : 'Dismiss'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              if (act.type === 'CREATE_PROJECT') {
                return (
                  <div key={idx} className="w-full rounded-2xl cf-glass p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <FolderPlus className="h-5 w-5 text-[#818CF8] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#818CF8]">
                          {isFa ? 'پیشنهاد ساخت پروژه' : 'PROPOSED PROJECT'}
                        </p>
                        <p className="text-[14.5px] font-semibold text-[#F4F5F8]">
                          {act.title}
                        </p>
                        <p className="text-[12px] text-[#8E95AD]">
                          {act.clientName} • {act.videoType} ({act.aspectRatio}) • {act.deadline}
                        </p>
                      </div>
                    </div>

                    {status === 'saved' && createdProject ? (
                      <Link
                        to={`/projects/${createdProject.id}`}
                        className="inline-flex items-center justify-center w-full rounded-full bg-emerald-500/20 text-emerald-400 py-2 text-[12.5px] font-semibold"
                      >
                        {isFa ? 'ساخته شد — باز کردن پروژه' : 'Created — Open Project'}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void confirmAction(msg.id, idx, act)}
                          className="flex-1 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] min-h-[40px] text-[12.5px] font-semibold text-white cursor-pointer"
                        >
                          {isFa ? 'تأیید و ساخت پروژه' : 'Confirm & Create Project'}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissAction(msg.id, idx)}
                          className="rounded-full border border-[var(--cf-border)] px-4 min-h-[40px] text-[12.5px] text-[#8E95AD] cursor-pointer"
                        >
                          {isFa ? 'لغو' : 'Dismiss'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <article key={idx} className="w-full rounded-2xl cf-glass p-4 space-y-3">
                  <header className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                      {act.title}
                    </h3>
                    <span className="font-mono text-[12px] text-[#818CF8] tabular-nums">
                      {act.totalDuration}
                    </span>
                  </header>

                  <div className="divide-y divide-[var(--cf-border)]">
                    {act.blocks.map((b, bIdx) => (
                      <div
                        key={bIdx}
                        className="py-2 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="text-[#F4F5F8]">{b.label}</span>
                        <span className="font-mono text-[12px] text-[#818CF8] tabular-nums shrink-0">
                          {b.timeRange}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={status === 'saved'}
                    onClick={() => void confirmAction(msg.id, idx, act)}
                    className="w-full rounded-full bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-55 min-h-[42px] text-[12.5px] font-semibold text-white transition-colors cursor-pointer"
                  >
                    {status === 'saved'
                      ? isFa
                        ? 'به برنامه امروز اضافه شد ✓'
                        : 'Applied to Schedule ✓'
                      : isFa
                        ? 'تأیید و اعمال در To-Do List'
                        : 'Confirm & Apply to Schedule'}
                  </button>
                </article>
              );
            })}
          </div>
        ))}
      </section>
      <div ref={bottomRef} />

      {/* Frosted Floating Prompt Bar */}
      <div className="fixed bottom-24 inset-x-3 max-w-[496px] md:max-w-xl mx-auto z-30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-center gap-1.5 rounded-full cf-glass p-1.5 ps-4 shadow-lg"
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
            className="flex-1 bg-transparent border-0 p-0 text-[13.5px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none min-h-[40px]"
          />
          {supportsVoice && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={isFa ? 'ورودی صوتی' : 'Voice input'}
              className={`inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0 transition-colors cursor-pointer ${
                listening
                  ? 'bg-rose-500 text-white cf-on-accent animate-pulse'
                  : 'text-[#8E95AD] hover:text-[#F4F5F8]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label={isFa ? 'ارسال' : 'Send'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-45 text-white shrink-0 transition-colors cursor-pointer"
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
