import { GoogleGenAI, Type } from '@google/genai';
import {
  isSafeHttpUrl,
  type AgentAction,
  type AgentChatResponse,
  type AppLanguage,
  type AspectRatio,
  type MagicIntakeExtracted,
  type ProjectDTO,
  type ProjectPriority,
  type TaskPriority,
  type VideoType,
  type WorkloadConflictWindow,
  type WorkloadOptimizationPlan,
} from '../types.ts';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

const PLACEHOLDER_KEYS = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'your_api_key_here',
  'REPLACE_ME',
]);

export function hasLiveGeminiKey(): boolean {
  const key = (process.env.GEMINI_API_KEY ?? '').trim();
  return key.length > 12 && !PLACEHOLDER_KEYS.has(key);
}

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorStatusCode(error: unknown): number | undefined {
  const err = error as { status?: number; code?: number; message?: string };
  if (typeof err?.status === 'number') return err.status;
  if (typeof err?.code === 'number') return err.code;
  const msg = String(err?.message ?? '');
  if (msg.includes('"code":429') || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (msg.includes('"code":403') || msg.includes('PERMISSION_DENIED')) return 403;
  if (msg.includes('"code":400') || msg.includes('API_KEY_INVALID')) return 400;
  if (msg.includes('"code":503') || msg.includes('UNAVAILABLE')) return 503;
  return undefined;
}

export function formatGeminiError(error: unknown, contextLabel: string): string {
  const code = getErrorStatusCode(error);
  if (code === 429) {
    return `${contextLabel} hit a Gemini rate/quota limit (429). Wait a few seconds and retry, or select a billing-enabled API key in Settings > Secrets for higher quota.`;
  }
  if (code === 403 || code === 400) {
    return `${contextLabel} could not authenticate with Gemini (${code}). Please check your API key in Settings > Secrets.`;
  }
  if (code === 503) {
    return `${contextLabel} is temporarily unavailable (503). Please retry in a moment.`;
  }
  const rawMsg = (error as Error)?.message ?? 'Unexpected AI service error';
  return `${contextLabel} failed: ${rawMsg.slice(0, 200)}`;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const code = getErrorStatusCode(err);
      const retryable = code === 429 || code === 503;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 1200 * Math.pow(2, attempt) + Math.floor(Math.random() * 350);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt++;
    }
  }
  throw lastError;
}

function extractJsonBlock(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizeVideoType(value: string | undefined): VideoType {
  const upper = (value ?? '').toUpperCase().trim();
  if (upper.includes('YOUTUBE') || upper.includes('YT') || upper.includes('LONG')) return 'YOUTUBE';
  if (upper.includes('DOC')) return 'DOCUMENTARY';
  if (upper.includes('AD') || upper.includes('COMMERCIAL') || upper.includes('PAID')) return 'AD';
  return 'REELS';
}

function normalizeAspectRatio(value: string | undefined, videoType: VideoType): AspectRatio {
  const cleaned = (value ?? '').trim();
  if (cleaned === '9:16' || cleaned === '16:9' || cleaned === '1:1') return cleaned;
  if (cleaned.includes('9') && cleaned.includes('16')) return '9:16';
  if (cleaned.includes('16') && cleaned.includes('9')) return '16:9';
  if (cleaned.includes('1:1') || cleaned.toLowerCase().includes('square')) return '1:1';
  return videoType === 'YOUTUBE' || videoType === 'DOCUMENTARY' ? '16:9' : '9:16';
}

function normalizePriority(value: string | undefined): ProjectPriority {
  const upper = (value ?? '').toUpperCase().trim();
  if (upper === 'URGENT' || upper === 'ASAP') return 'URGENT';
  if (upper === 'HIGH') return 'HIGH';
  if (upper === 'LOW') return 'LOW';
  return 'MEDIUM';
}

function resolveRelativeDateFallback(rawMessage: string, todayIso: string): string {
  const base = new Date(`${todayIso}T12:00:00`);
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const lower = rawMessage.toLowerCase();

  const formatIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const explicitIso = rawMessage.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (explicitIso) return explicitIso[1];

  if (lower.includes('tomorrow')) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + 1);
    return formatIso(d);
  }

  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let idx = 0; idx < weekdays.length; idx++) {
    const dayName = weekdays[idx];
    if (lower.includes(dayName)) {
      const currentDow = safeBase.getDay();
      let delta = (idx - currentDow + 7) % 7;
      if (delta === 0 || lower.includes(`next ${dayName}`)) {
        delta = delta === 0 ? 7 : delta + (delta <= 2 ? 7 : 0);
      }
      const d = new Date(safeBase);
      d.setDate(d.getDate() + delta);
      return formatIso(d);
    }
  }

  const inDays = lower.match(/in\s+(\d{1,2})\s+days?/);
  if (inDays) {
    const d = new Date(safeBase);
    d.setDate(d.getDate() + Number(inDays[1]));
    return formatIso(d);
  }

  const fallback = new Date(safeBase);
  fallback.setDate(fallback.getDate() + 4);
  return formatIso(fallback);
}

function buildDemoMagicIntake(rawMessage: string, todayIso: string): MagicIntakeExtracted {
  const urls = rawMessage.match(/https?:\/\/[^\s)>,]+/g) ?? [];
  const lower = rawMessage.toLowerCase();

  let videoType: VideoType = 'REELS';
  if (lower.includes('youtube') || lower.includes('yt ') || lower.includes('10 min') || lower.includes('episode')) {
    videoType = 'YOUTUBE';
  } else if (lower.includes('documentary') || lower.includes('mini-doc') || lower.includes('doc ')) {
    videoType = 'DOCUMENTARY';
  } else if (lower.includes('ad ') || lower.includes('ads') || lower.includes('paid social') || lower.includes('commercial') || lower.includes('ugc')) {
    videoType = 'AD';
  }

  let aspectRatio: AspectRatio = videoType === 'YOUTUBE' || videoType === 'DOCUMENTARY' ? '16:9' : '9:16';
  if (lower.includes('16:9') || lower.includes('horizontal') || lower.includes('landscape')) {
    aspectRatio = '16:9';
  } else if (lower.includes('1:1') || lower.includes('square')) {
    aspectRatio = '1:1';
  } else if (lower.includes('9:16') || lower.includes('vertical') || lower.includes('reel') || lower.includes('tiktok')) {
    aspectRatio = '9:16';
  }

  let priority: ProjectPriority = 'MEDIUM';
  if (lower.includes('urgent') || lower.includes('asap') || lower.includes('rush') || lower.includes('tomorrow')) {
    priority = 'URGENT';
  } else if (lower.includes('high priority') || lower.includes('launch') || lower.includes('next ')) {
    priority = 'HIGH';
  }

  const nameMatch =
    rawMessage.match(/(?:from|hi,? i['’]?m|this is|hey[,! ]+(?:it['’]?s|i['’]?m))\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/) ??
    rawMessage.match(/(?:client|brand|company)\s*[:\-]\s*([^\n,]+)/i) ??
    rawMessage.match(/(?:—|-|thanks,?|cheers,?|best,?)\s*\n?\s*([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);

  const clientName = nameMatch?.[1]?.trim() || 'Inbound Studio Client';

  const contactMatch =
    rawMessage.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) ??
    rawMessage.match(/@[a-zA-Z0-9._]{2,}/);

  const lines = rawMessage
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 8);

  const titleTopic =
    lines[0]
      ?.replace(/https?:\/\/\S+/g, '')
      .replace(/^(hey|hi|hello|yo)[^a-z0-9]*[a-z]*[,!.\s]*/i, '')
      .trim()
      .slice(0, 56) || 'Client Video Edit';

  const title =
    titleTopic.length > 10
      ? titleTopic.charAt(0).toUpperCase() + titleTopic.slice(1)
      : `${clientName} ${videoType === 'REELS' ? 'Launch Reel' : 'Video Edit'}`;

  const deliverables = lines
    .filter((l) => !/^https?:\/\//.test(l))
    .slice(0, 4)
    .map((l) => l.replace(/https?:\/\/\S+/g, '').trim())
    .filter((l) => l.length > 5);

  const finalDeliverables =
    deliverables.length > 0
      ? deliverables
      : [
          `Deliver polished ${aspectRatio} ${videoType.toLowerCase()} cut matching client brand tone.`,
          'Apply clean pacing, color balance, and balanced audio levels (-14 LUFS).',
          'Export final master plus social-safe captioned version.',
        ];

  return {
    title,
    clientName,
    clientContact: contactMatch?.[0] ?? '',
    deadline: resolveRelativeDateFallback(rawMessage, todayIso),
    videoType,
    aspectRatio,
    priority,
    rawFootageLink: urls[0] ?? '',
    extraFootageLinks: urls.slice(1),
    deliverables: finalDeliverables,
    briefSummary: finalDeliverables.map((d) => `• ${d}`).join('\n'),
    isDemo: true,
  };
}

export async function parseMagicIntake(
  rawMessage: string,
  todayIso: string,
  lang: AppLanguage = 'en'
): Promise<MagicIntakeExtracted> {
  if (!hasLiveGeminiKey()) {
    return buildDemoMagicIntake(rawMessage, todayIso);
  }

  const langRule =
    lang === 'fa'
      ? ' Write the title and deliverables strictly in natural, fluent Persian (Farsi) while keeping enum values (videoType, aspectRatio, priority) and YYYY-MM-DD dates in English/ASCII.'
      : '';

  const ai = getGeminiClient();
  const response = await callWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Today's date is ${todayIso}. Parse the following messy client message into a structured video editing project brief:\n\n"""\n${rawMessage}\n"""`,
      config: {
        systemInstruction:
          'You are an executive post-production producer for a freelance video editor. Extract accurate project details from unstructured client messages. Convert relative dates (like "next Thursday", "پنجشنبه هفته بعد", "فردا", "by Friday", "in 3 days") into exact YYYY-MM-DD dates using today\'s date provided in the prompt. Classify videoType strictly as REELS, YOUTUBE, AD, or DOCUMENTARY. Classify aspectRatio strictly as 9:16, 16:9, or 1:1. Classify priority strictly as LOW, MEDIUM, HIGH, or URGENT. Write deliverables as 3 to 5 concise, actionable bullet points.' +
          langRule,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Clear, concise project title' },
            clientName: { type: Type.STRING, description: 'Client person or brand name' },
            clientContact: { type: Type.STRING, description: 'Email, handle, or phone if present, else empty string' },
            deadline: { type: Type.STRING, description: 'Exact resolved deadline in YYYY-MM-DD format' },
            videoType: { type: Type.STRING, description: 'One of REELS, YOUTUBE, AD, DOCUMENTARY' },
            aspectRatio: { type: Type.STRING, description: 'One of 9:16, 16:9, 1:1' },
            priority: { type: Type.STRING, description: 'One of LOW, MEDIUM, HIGH, URGENT' },
            rawFootageLink: { type: Type.STRING, description: 'Primary Google Drive / Frame.io / Dropbox URL or empty string' },
            extraFootageLinks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Any additional footage or asset URLs',
            },
            deliverables: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Clean actionable list of deliverables and creative requirements',
            },
          },
          required: [
            'title',
            'clientName',
            'deadline',
            'videoType',
            'aspectRatio',
            'priority',
            'deliverables',
          ],
        },
      },
    })
  );

  const text = (response.text ?? '').trim();
  const parsed = JSON.parse(extractJsonBlock(text)) as Partial<MagicIntakeExtracted>;
  const videoType = normalizeVideoType(parsed.videoType);
  const aspectRatio = normalizeAspectRatio(parsed.aspectRatio, videoType);
  const priority = normalizePriority(parsed.priority);
  const deliverables = Array.isArray(parsed.deliverables)
    ? parsed.deliverables.map((d) => String(d).trim()).filter(Boolean)
    : [];

  const deadlineValid =
    typeof parsed.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.deadline.trim())
      ? parsed.deadline.trim()
      : resolveRelativeDateFallback(rawMessage, todayIso);

  return {
    title: (parsed.title || 'New Video Project').trim(),
    clientName: (parsed.clientName || 'Client').trim(),
    clientContact: (parsed.clientContact || '').trim(),
    deadline: deadlineValid,
    videoType,
    aspectRatio,
    priority,
    rawFootageLink: isSafeHttpUrl(parsed.rawFootageLink || '') ? (parsed.rawFootageLink || '').trim() : '',
    extraFootageLinks: Array.isArray(parsed.extraFootageLinks)
      ? parsed.extraFootageLinks.filter((u) => typeof u === 'string' && isSafeHttpUrl(u))
      : [],
    deliverables,
    briefSummary:
      deliverables.length > 0
        ? deliverables.map((d) => `• ${d}`).join('\n')
        : '• Review raw footage and confirm creative cut structure.',
    isDemo: false,
  };
}

export async function formatPublicIntakeBrief(input: {
  clientName: string;
  title: string;
  videoType: VideoType;
  aspectRatio: AspectRatio;
  deadline: string;
  notes: string;
  lang?: AppLanguage;
}): Promise<{ briefSummary: string; isDemo: boolean }> {
  const isFa = input.lang === 'fa';
  if (!hasLiveGeminiKey()) {
    const cleanLines = input.notes
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const bullets = isFa
      ? [
          `• فرمت خروجی: ${input.videoType} با نسبت تصویر ${input.aspectRatio} برای ${input.clientName}.`,
          `• موعد تحویل هدف: ${input.deadline} — ارسال نسخه اولیه برای بازبینی حداقل ۲۴ ساعت قبل.`,
          ...(cleanLines.length > 0
            ? cleanLines.slice(0, 4).map((l) => `• نکته مشتری: ${l.replace(/^[-•*]\s*/, '')}`)
            : ['• تدوین استاندارد استودیویی با ریتم مناسب، اصلاح رنگ و بالانس صدای ۱۴- LUFS.']),
        ]
      : [
          `• Format: ${input.videoType} master deliverable in ${input.aspectRatio} aspect ratio for ${input.clientName}.`,
          `• Target Delivery: ${input.deadline} — schedule first rough cut check-in 24h prior.`,
          ...(cleanLines.length > 0
            ? cleanLines.slice(0, 4).map((l) => `• Client Direction: ${l.replace(/^[-•*]\s*/, '')}`)
            : ['• Creative Direction: Standard studio pacing, color balance, and loudness-normalized audio mix.']),
        ];
    return { briefSummary: bullets.join('\n'), isDemo: true };
  }

  const ai = getGeminiClient();
  const response = await callWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Client: ${input.clientName}\nProject: ${input.title}\nType: ${input.videoType} (${input.aspectRatio})\nDeadline: ${input.deadline}\nClient Notes:\n${input.notes || 'No extra notes provided.'}`,
      config: {
        systemInstruction: isFa
          ? 'این سفارش ویدیویی را در ۳ تا ۵ بولت‌پوینت کوتاه، حرفه‌ای و کاربردی برای تدوینگر به زبان فارسی روان خلاصه کن (هر خط با "• " شروع شود). زیر ۹۰ کلمه باشد.'
          : 'Summarize this client video order into 3 to 5 crisp, scannable production bullet points starting with "• ". Keep it under 90 words, actionable for a video editor, and free of fluff.',
      },
    })
  );

  const text = (response.text ?? '').trim();
  return {
    briefSummary: text || `• Produce ${input.videoType} (${input.aspectRatio}) edit for ${input.clientName}.`,
    isDemo: false,
  };
}

export async function analyzeWorkloadSchedule(input: {
  projects: ProjectDTO[];
  conflicts: WorkloadConflictWindow[];
  limitPer48h: number;
  todayIso: string;
  lang?: AppLanguage;
}): Promise<WorkloadOptimizationPlan> {
  const activeProjects = input.projects.filter((p) => p.status !== 'DELIVERED');
  const isFa = input.lang === 'fa';

  if (!hasLiveGeminiKey()) {
    const priorityRank: Record<string, number> = {
      URGENT: 0,
      HIGH: 1,
      MEDIUM: 2,
      LOW: 3,
    };
    const sorted = [...activeProjects].sort((a, b) => {
      const dateDiff = new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      if (Math.abs(dateDiff) > 24 * 60 * 60 * 1000) return dateDiff;
      return (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
    });

    if (isFa) {
      return {
        headline:
          input.conflicts.length > 0
            ? `${input.conflicts.length} بازه تداخل کاری شناسایی شد — تدوین پروژه‌های فوری را جلو بیندازید`
            : 'برنامه کاری شما در محدوده ظرفیت ۴۸ ساعته کاملاً متعادل است',
        riskAssessment:
          input.conflicts.length > 0
            ? `تعداد تحویل‌های فعال شما از سقف ${input.limitPer48h} پروژه در ۴۸ ساعت عبور کرده است. ابتدا اصلاحات پروژه‌های در حال بازبینی را ببندید تا رندر نهایی در روز تحویل تداخل نکند.`
            : `تمام ${activeProjects.length} پروژه فعال در محدوده سقف ${input.limitPer48h} پروژه در ۴۸ ساعت قرار دارند.`,
        recommendedOrder: sorted.map((p, idx) => ({
          projectId: p.id,
          projectTitle: p.title,
          clientName: p.clientName,
          deadline: p.deadline.slice(0, 10),
          suggestedStart:
            idx === 0 ? 'شروع فوری (بلاک اول)' : idx === 1 ? 'بلاک بعدی (عصر امروز)' : `اولویت شماره ${idx + 1}`,
          rationale:
            p.status === 'IN_REVISION'
              ? 'در مرحله بازبینی است — بستن سریع اصلاحات این پروژه ظرفیت روزهای آینده را آزاد می‌کند.'
              : p.priority === 'URGENT'
                ? 'اولویت فوری با کمترین فاصله تا ددلاین؛ تدوین اولیه و لینک بازبینی را اول آماده کنید.'
                : 'ساخت پروکسی و تدوین اولیه بلافاصله پس از خروجی پروژه‌های فوری‌تر.',
        })),
        tacticalTips: [
          'لینک نسخه اولیه (Rough Cut) را حداقل ۱۸ ساعت قبل از ددلاین نهایی بفرستید تا اصلاحات در روز شلوغ انباشته نشود.',
          'رندرهای سنگین 4K و موشن‌گرافیک‌ها را شبانه در صف خروجی قرار دهید.',
          'پروژه‌های هم‌فرمت (مثل ریلز ۹:۱۶) را پشت سر هم تدوین کنید تا از پریست‌های زیرنویس مشترک استفاده شود.',
        ],
        isDemo: true,
      };
    }

    const headline =
      input.conflicts.length > 0
        ? `${input.conflicts.length} overload window${input.conflicts.length > 1 ? 's' : ''} detected — front-load urgent assembly cuts immediately`
        : 'Pipeline schedule is balanced within your 48-hour delivery threshold';

    return {
      headline,
      riskAssessment:
        input.conflicts.length > 0
          ? `Your active slate exceeds ${input.limitPer48h} deliveries per 48 hours (${input.conflicts[0].summary}). Lock revisions on high-priority cuts first so render exports do not collide on deadline day.`
          : `All ${activeProjects.length} active edits sit comfortably within your ${input.limitPer48h}-per-48h limit. Use spare buffer time to prep proxies and hook selects for upcoming new requests.`,
      recommendedOrder: sorted.map((p, idx) => ({
        projectId: p.id,
        projectTitle: p.title,
        clientName: p.clientName,
        deadline: p.deadline.slice(0, 10),
        suggestedStart: idx === 0 ? 'Start immediately (Block 1)' : idx === 1 ? 'Next edit block (Same day PM)' : `Queue block ${idx + 1}`,
        rationale:
          p.status === 'IN_REVISION'
            ? 'Already in revision — fast feedback turnaround clears a slot from the crunch window.'
            : p.priority === 'URGENT'
              ? 'Urgent priority with tightest delivery buffer; complete assembly & client review link first.'
              : `Batch ${p.videoType.toLowerCase()} proxy ingest and rough cut immediately after higher-priority exports.`,
      })),
      tacticalTips: [
        'Send rough-cut review links at least 18 hours before final delivery to absorb revision notes outside deadline peaks.',
        'Pre-render heavy 4K motion graphics and captions overnight so daytime slots stay focused on storytelling cuts.',
        'Batch similar aspect-ratio projects (e.g., 9:16 Reels/Ads) back-to-back to reuse caption presets and safe-zone templates.',
      ],
      isDemo: true,
    };
  }

  const ai = getGeminiClient();
  const payload = activeProjects.map((p) => ({
    id: p.id,
    title: p.title,
    clientName: p.clientName,
    status: p.status,
    priority: p.priority,
    deadline: p.deadline.slice(0, 10),
    videoType: p.videoType,
    aspectRatio: p.aspectRatio,
    pendingRevisions: p.revisions.filter((r) => !r.completed).length,
  }));

  const response = await callWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Today is ${input.todayIso}. Editor limit: max ${input.limitPer48h} deliveries per 48 hours.\nActive projects: ${JSON.stringify(payload)}\nDetected 48-hour conflict windows: ${JSON.stringify(input.conflicts)}\nGenerate an optimal editing execution order and schedule strategy.`,
      config: {
        systemInstruction:
          'You are a post-production scheduling producer. Analyze the video editor\'s active projects and detected 48-hour deadline conflicts. Return an actionable, realistic execution order prioritizing urgent deadlines, quick revision turnarounds, and render-time batching.' +
          (isFa
            ? ' Write headline, riskAssessment, suggestedStart, rationale, and tacticalTips in natural, fluent Persian (Farsi) while keeping projectId and YYYY-MM-DD deadline strings unchanged.'
            : ''),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            riskAssessment: { type: Type.STRING },
            recommendedOrder: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  projectId: { type: Type.STRING },
                  projectTitle: { type: Type.STRING },
                  clientName: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                  suggestedStart: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['projectId', 'projectTitle', 'clientName', 'deadline', 'suggestedStart', 'rationale'],
              },
            },
            tacticalTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['headline', 'riskAssessment', 'recommendedOrder', 'tacticalTips'],
        },
      },
    })
  );

  const parsed = JSON.parse(extractJsonBlock(response.text ?? '{}')) as Omit<
    WorkloadOptimizationPlan,
    'isDemo'
  >;

  return {
    headline: parsed.headline || 'Recommended Post-Production Schedule',
    riskAssessment: parsed.riskAssessment || '',
    recommendedOrder: Array.isArray(parsed.recommendedOrder) ? parsed.recommendedOrder : [],
    tacticalTips: Array.isArray(parsed.tacticalTips) ? parsed.tacticalTips : [],
    isDemo: false,
  };
}

function buildDemoAgentResponse(message: string, todayIso: string, lang: AppLanguage): AgentChatResponse {
  const lower = message.toLowerCase();
  const isFa = lang === 'fa' || /[\u0600-\u06FF]/.test(message);

  if (lower.includes('پروژه') || lower.includes('project') || lower.includes('کلاینت') || lower.includes('client') || lower.includes('ریلز') || lower.includes('reel')) {
    const extracted = buildDemoMagicIntake(message, todayIso);
    return {
      reply: isFa
        ? `پروژه «${extracted.title}» را با مشخصات مورد نظر آماده و به بخش پروژه‌ها اضافه کردم.`
        : `Created project "${extracted.title}" and added it to your pipeline.`,
      actions: [
        {
          type: 'CREATE_PROJECT',
          title: extracted.title,
          clientName: extracted.clientName,
          deadline: extracted.deadline,
          videoType: extracted.videoType,
          aspectRatio: extracted.aspectRatio,
          priority: extracted.priority,
          briefSummary: extracted.briefSummary,
          rawFootageLink: extracted.rawFootageLink,
        },
      ],
      isDemo: true,
    };
  }

  if (lower.includes('تسک') || lower.includes('کار') || lower.includes('task') || lower.includes('todo') || lower.includes('یادآور')) {
    const dateKey = resolveRelativeDateFallback(message, todayIso);
    const cleanTitle = message.replace(/^(یه |یک )?(تسک|کار|add task|create task)\s*(بزن|بساز|اضافه کن|بگذار|for)?\s*/i, '').trim() || (isFa ? 'کار تدوین جدید' : 'New Edit Task');
    return {
      reply: isFa
        ? `تسک «${cleanTitle}» برای تاریخ ${dateKey} به لیست کارها اضافه شد.`
        : `Added task "${cleanTitle}" for ${dateKey} to your To-Do list.`,
      actions: [
        {
          type: 'CREATE_TASK',
          title: cleanTitle.slice(0, 120),
          dateKey,
          priority: lower.includes('فوری') || lower.includes('urgent') ? 'HIGH' : 'MEDIUM',
          notes: '',
        },
      ],
      isDemo: true,
    };
  }

  return {
    reply: isFa
      ? 'برنامه پیشنهادی تدوین برای امروز را به ۳ بلاک زمانی تقسیم کردم. می‌توانید با یک کلیک آن را به لیست کارها و زمان‌بندی اضافه کنید:'
      : 'I broke your delivery into three focused edit blocks. Tap Apply to Schedule to add them to your To-Do list:',
    actions: [
      {
        type: 'SCHEDULE_PLAN',
        title: isFa ? 'برنامه پیشنهادی تدوین' : 'Proposed Edit Plan',
        totalDuration: '4H 45M',
        blocks: [
          { label: isFa ? 'سینک صدا و ساخت پروکسی' : 'Proxy & Beat Sync', timeRange: '13:00–14:30', priority: 'HIGH' },
          { label: isFa ? 'تدوین اصلی و اصلاح رنگ' : 'VFX Cleanup & Grade', timeRange: '14:30–16:45', priority: 'MEDIUM' },
          { label: isFa ? 'خروجی نهایی و بازبینی' : '9:16 Master Export', timeRange: '17:00–17:45', priority: 'HIGH' },
        ],
      },
    ],
    isDemo: true,
  };
}

export async function runAgentCommand(input: {
  message: string;
  todayIso: string;
  lang: AppLanguage;
  projects: ProjectDTO[];
}): Promise<AgentChatResponse> {
  if (!hasLiveGeminiKey()) {
    return buildDemoAgentResponse(input.message, input.todayIso, input.lang);
  }

  const ai = getGeminiClient();
  const projectList = input.projects.slice(0, 12).map((p) => ({
    id: p.id,
    title: p.title,
    clientName: p.clientName,
    deadline: p.deadline.slice(0, 10),
    status: p.status,
  }));

  const isFa = input.lang === 'fa' || /[\u0600-\u06FF]/.test(input.message);

  const response = await callWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Today's date is ${input.todayIso}.\nExisting projects: ${JSON.stringify(projectList)}\nUser request: """${input.message}"""`,
      config: {
        systemInstruction:
          'You are CutFlow AI Agent, an intelligent post-production assistant for a video editor. ' +
          'Analyze the user\'s request and decide what concrete actions to take:\n' +
          '1. If the user asks to add/create a task/todo/reminder (e.g. "یه تسک بزن...", "add task..."), output a CREATE_TASK action with title, dateKey (YYYY-MM-DD resolved from today\'s date), priority (LOW|MEDIUM|HIGH), optional notes, and optional matching projectId.\n' +
          '2. If the user asks to add/create a project or pastes a client brief/description (e.g. "یه پروژه اضافه کن...", "new project for..."), output a CREATE_PROJECT action with title, clientName, deadline (YYYY-MM-DD), videoType (REELS|YOUTUBE|AD|DOCUMENTARY), aspectRatio (9:16|16:9|1:1), priority (LOW|MEDIUM|HIGH|URGENT), briefSummary, and optional rawFootageLink.\n' +
          '3. If the user asks to plan their day, schedule edits, or optimize time, output a SCHEDULE_PLAN action with title, totalDuration (e.g. "4H 30M"), and blocks ([{label, timeRange, priority}]).\n' +
          '4. You can also combine multiple actions if asked.\n' +
          (isFa
            ? 'Write "reply", task/project titles, notes, briefSummary, and block labels in natural fluent Persian (Farsi), while keeping enum values and YYYY-MM-DD dates in ASCII.'
            : 'Write "reply" and descriptions in concise, production-savvy English.') +
          '\nReturn strictly valid JSON with keys "reply" (string) and "actions" (array).',
        responseMimeType: 'application/json',
      },
    })
  );

  const parsed = JSON.parse(extractJsonBlock(response.text ?? '{}')) as {
    reply?: string;
    actions?: Array<Record<string, unknown>>;
  };

  const actions: AgentAction[] = [];
  for (const raw of Array.isArray(parsed.actions) ? parsed.actions : []) {
    const type = String(raw?.type ?? '').toUpperCase();
    if (type === 'CREATE_TASK') {
      const dateRaw = String(raw.dateKey ?? '').trim();
      actions.push({
        type: 'CREATE_TASK',
        title: String(raw.title ?? 'New Task').trim(),
        dateKey: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : input.todayIso,
        priority: (['LOW', 'MEDIUM', 'HIGH'].includes(String(raw.priority).toUpperCase())
          ? String(raw.priority).toUpperCase()
          : 'MEDIUM') as TaskPriority,
        notes: String(raw.notes ?? '').trim(),
        projectId: raw.projectId ? String(raw.projectId) : null,
      });
    } else if (type === 'CREATE_PROJECT') {
      const vt = normalizeVideoType(String(raw.videoType ?? 'REELS'));
      const dlRaw = String(raw.deadline ?? '').trim();
      actions.push({
        type: 'CREATE_PROJECT',
        title: String(raw.title ?? 'New Project').trim(),
        clientName: String(raw.clientName ?? 'Client').trim(),
        deadline: /^\d{4}-\d{2}-\d{2}$/.test(dlRaw) ? dlRaw : resolveRelativeDateFallback(input.message, input.todayIso),
        videoType: vt,
        aspectRatio: normalizeAspectRatio(String(raw.aspectRatio ?? ''), vt),
        priority: normalizePriority(String(raw.priority ?? 'MEDIUM')),
        briefSummary: String(raw.briefSummary ?? '').trim(),
        rawFootageLink: isSafeHttpUrl(String(raw.rawFootageLink ?? '')) ? String(raw.rawFootageLink).trim() : '',
      });
    } else if (type === 'SCHEDULE_PLAN') {
      const blocksRaw = Array.isArray(raw.blocks) ? raw.blocks : [];
      actions.push({
        type: 'SCHEDULE_PLAN',
        title: String(raw.title ?? 'Proposed Edit Plan').trim(),
        totalDuration: String(raw.totalDuration ?? '3H').trim(),
        blocks: blocksRaw.map((b) => {
          const obj = b as Record<string, unknown>;
          return {
            label: String(obj.label ?? 'Edit Block').trim(),
            timeRange: String(obj.timeRange ?? '14:00–15:30').trim(),
            priority: (['LOW', 'MEDIUM', 'HIGH'].includes(String(obj.priority).toUpperCase())
              ? String(obj.priority).toUpperCase()
              : 'MEDIUM') as TaskPriority,
          };
        }),
      });
    }
  }

  return {
    reply: String(parsed.reply ?? (isFa ? 'انجام شد.' : 'Done.')).trim(),
    actions,
    isDemo: false,
  };
}
