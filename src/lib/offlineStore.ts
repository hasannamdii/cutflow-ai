import {
  computeConflictWindows,
  dateKeyFromDate,
  isSafeHttpUrl,
  type AgentAction,
  type AgentChatResponse,
  type AppHealthStatus,
  type AppLanguage,
  type AspectRatio,
  type DailyTaskDTO,
  type FootageLinkDTO,
  type MagicIntakeExtracted,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
  type ReferenceItemDTO,
  type RevisionItemDTO,
  type TaskPriority,
  type VideoType,
  type WorkloadConflictWindow,
  type WorkloadOptimizationPlan,
} from '../types';

const PROJECTS_KEY = 'cutflow_offline_projects_v1';
const TASKS_KEY = 'cutflow_offline_tasks_v1';
const OFFLINE_API_KEY_STORAGE = 'cutflow_offline_gemini_key';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeTrackingCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `CF-${year}-${suffix}`;
}

function addDaysIso(days: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 17, 0, 0, 0);
  return d.toISOString();
}

function seedProjects(): ProjectDTO[] {
  const nowIso = new Date().toISOString();
  const p1Id = 'proj_seed_1';
  const p2Id = 'proj_seed_2';
  return [
    {
      id: p1Id,
      trackingCode: 'CF-2026-1042',
      title: 'Launch Reel: AeroPulse Carbon Runner',
      clientName: 'Veloce Athletics',
      clientContact: 'maya@veloceathletics.co',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      deadline: addDaysIso(2),
      videoType: 'REELS',
      aspectRatio: '9:16',
      rawFootageLink: 'https://drive.google.com/drive/folders/veloce-aeropulse-raw-4k',
      briefSummary:
        '• Deliver a 42-second vertical launch reel showcasing the AeroPulse carbon-plate midsole flex in 120fps.\n• Open with a 2-second kinetic cold open before dropping into percussion-synced stride cuts.',
      revisionNotes: 'Keep grade cool and crisp under stadium floodlights.',
      createdAt: nowIso,
      updatedAt: nowIso,
      footageLinks: [
        {
          id: 'ft_seed_1',
          projectId: p1Id,
          label: 'A-Cam RED Komodo 120fps Track Takes',
          url: 'https://drive.google.com/drive/folders/veloce-aeropulse-raw-4k',
          createdAt: nowIso,
        },
      ],
      references: [
        {
          id: 'ref_seed_1',
          projectId: p1Id,
          title: 'Nike Vaporfly Kinetic Stride Cutdown',
          url: 'https://www.instagram.com/nikerunning/',
          creator: 'Nike Running Creative',
          styleNotes: 'Match-cut heel strikes across three surfaces with sub-bass riser.',
          source: 'MANUAL',
          createdAt: nowIso,
        },
      ],
      revisions: [
        {
          id: 'rev_seed_1',
          projectId: p1Id,
          text: 'Trim intro cold open to 2.2s before first beat drop',
          completed: true,
          category: 'CLIENT_NOTE',
          createdAt: nowIso,
        },
        {
          id: 'rev_seed_2',
          projectId: p1Id,
          text: 'Lift shadows +8% on macro carbon plate shot at 0:14',
          completed: false,
          category: 'CLIENT_NOTE',
          createdAt: nowIso,
        },
      ],
    },
    {
      id: p2Id,
      trackingCode: 'CF-2026-1048',
      title: 'Founder Documentary: Inside Zero-Latency Audio',
      clientName: 'Kestrel Acoustics',
      clientContact: 'devon@kestrel.audio',
      status: 'IN_REVISION',
      priority: 'HIGH',
      deadline: addDaysIso(3),
      videoType: 'YOUTUBE',
      aspectRatio: '16:9',
      rawFootageLink: 'https://frame.io/presentations/kestrel-doc-a-cam-b-cam',
      briefSummary:
        '• Edit an 11-minute YouTube mini-documentary following Kestrel Acoustics through their anechoic chamber prototype test.',
      revisionNotes: 'Tighten dialogue trims between 4:20 and 6:00.',
      createdAt: nowIso,
      updatedAt: nowIso,
      footageLinks: [],
      references: [],
      revisions: [
        {
          id: 'rev_seed_3',
          projectId: p2Id,
          text: 'Normalize founder lavalier mic to -14 LUFS across Act 2',
          completed: false,
          category: 'CLIENT_NOTE',
          createdAt: nowIso,
        },
      ],
    },
  ];
}

function seedTasks(projects: ProjectDTO[]): DailyTaskDTO[] {
  const nowIso = new Date().toISOString();
  const todayKey = dateKeyFromDate(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = dateKeyFromDate(tomorrow);

  return [
    {
      id: 'task_seed_1',
      dateKey: todayKey,
      title: 'Sync RED 120fps proxies & build rough assembly',
      notes: 'Check audio scratch track alignment before beat-cut pass.',
      completed: false,
      priority: 'HIGH',
      reminderDaysBefore: 0,
      reminderDismissed: false,
      projectId: projects[0]?.id ?? null,
      projectTitle: projects[0]?.title ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task_seed_2',
      dateKey: tomorrowKey,
      title: 'Send Frame.io rough cut link to client for review',
      notes: 'Export 1080p H.264 watermarked preview.',
      completed: false,
      priority: 'MEDIUM',
      reminderDaysBefore: 1,
      reminderDismissed: false,
      projectId: projects[0]?.id ?? null,
      projectTitle: projects[0]?.title ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function readProjects(): ProjectDTO[] {
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  const seeded = seedProjects();
  writeProjects(seeded);
  return seeded;
}

function writeProjects(projects: ProjectDTO[]): void {
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // ignore quota errors
  }
}

function readTasks(): DailyTaskDTO[] {
  try {
    const raw = window.localStorage.getItem(TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  const seeded = seedTasks(readProjects());
  writeTasks(seeded);
  return seeded;
}

function writeTasks(tasks: DailyTaskDTO[]): void {
  try {
    window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // ignore quota errors
  }
}

function getOfflineGeminiKey(): string {
  try {
    return (window.localStorage.getItem(OFFLINE_API_KEY_STORAGE) ?? '').trim();
  } catch {
    return '';
  }
}

async function callGeminiDirect(prompt: string, systemInstruction: string): Promise<string | null> {
  const key = getOfflineGeminiKey();
  if (!key) return null;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

function normalizeDeadlineIso(raw: string): string {
  const trimmed = raw.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T17:00:00` : trimmed;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? addDaysIso(3) : d.toISOString();
}

export const offlineStore = {
  getHealth(): AppHealthStatus {
    const projects = readProjects();
    return {
      ok: true,
      aiMode: getOfflineGeminiKey() ? 'LIVE' : 'DEMO',
      model: 'gemini-4-hydrogen (offline-app)',
      projectCount: projects.length,
    };
  },

  listProjects(): ProjectDTO[] {
    return readProjects().sort((a, b) => a.deadline.localeCompare(b.deadline));
  },

  getProject(id: string): ProjectDTO {
    const found = readProjects().find((p) => p.id === id);
    if (!found) throw new Error('Project not found');
    return found;
  },

  createProject(payload: {
    title: string;
    clientName: string;
    clientContact?: string;
    status?: ProjectStatus;
    priority?: ProjectPriority;
    deadline: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    rawFootageLink?: string;
    briefSummary?: string;
    revisionNotes?: string;
    extraFootageLinks?: Array<{ label: string; url: string }>;
  }): ProjectDTO {
    const projects = readProjects();
    const nowIso = new Date().toISOString();
    const id = makeId('proj');
    const footageLinks: FootageLinkDTO[] = [];
    if (payload.rawFootageLink && isSafeHttpUrl(payload.rawFootageLink)) {
      footageLinks.push({
        id: makeId('ft'),
        projectId: id,
        label: 'Primary Raw Footage Folder',
        url: payload.rawFootageLink,
        createdAt: nowIso,
      });
    }
    for (const extra of payload.extraFootageLinks ?? []) {
      if (isSafeHttpUrl(extra.url) && !footageLinks.some((f) => f.url === extra.url)) {
        footageLinks.push({
          id: makeId('ft'),
          projectId: id,
          label: extra.label,
          url: extra.url,
          createdAt: nowIso,
        });
      }
    }

    const created: ProjectDTO = {
      id,
      trackingCode: makeTrackingCode(),
      title: payload.title,
      clientName: payload.clientName,
      clientContact: payload.clientContact ?? '',
      status: payload.status ?? 'NEW_REQUEST',
      priority: payload.priority ?? 'MEDIUM',
      deadline: normalizeDeadlineIso(payload.deadline),
      videoType: payload.videoType,
      aspectRatio: payload.aspectRatio,
      rawFootageLink: payload.rawFootageLink ?? '',
      briefSummary: payload.briefSummary ?? '',
      revisionNotes: payload.revisionNotes ?? '',
      createdAt: nowIso,
      updatedAt: nowIso,
      footageLinks,
      references: [],
      revisions: [],
    };
    writeProjects([created, ...projects]);
    return created;
  },

  updateProject(
    id: string,
    payload: Partial<{
      title: string;
      clientName: string;
      clientContact: string;
      status: ProjectStatus;
      priority: ProjectPriority;
      deadline: string;
      videoType: VideoType;
      aspectRatio: AspectRatio;
      rawFootageLink: string;
      briefSummary: string;
      revisionNotes: string;
    }>
  ): ProjectDTO {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Project not found');
    const updated: ProjectDTO = {
      ...projects[idx],
      ...payload,
      deadline:
        payload.deadline !== undefined ? normalizeDeadlineIso(payload.deadline) : projects[idx].deadline,
      updatedAt: new Date().toISOString(),
    };
    projects[idx] = updated;
    writeProjects(projects);
    return updated;
  },

  deleteProject(id: string): void {
    const projects = readProjects().filter((p) => p.id !== id);
    writeProjects(projects);
  },

  listTasks(dateKey?: string): DailyTaskDTO[] {
    const tasks = readTasks();
    return dateKey ? tasks.filter((t) => t.dateKey === dateKey) : tasks;
  },

  createTask(payload: {
    dateKey: string;
    title: string;
    notes?: string;
    priority?: TaskPriority;
    reminderDaysBefore?: number | null;
    projectId?: string | null;
  }): DailyTaskDTO {
    const tasks = readTasks();
    const projects = readProjects();
    const proj = payload.projectId ? projects.find((p) => p.id === payload.projectId) : null;
    const nowIso = new Date().toISOString();
    const created: DailyTaskDTO = {
      id: makeId('task'),
      dateKey: payload.dateKey,
      title: payload.title,
      notes: payload.notes ?? '',
      completed: false,
      priority: payload.priority ?? 'MEDIUM',
      reminderDaysBefore: payload.reminderDaysBefore ?? 1,
      reminderDismissed: false,
      projectId: proj ? proj.id : null,
      projectTitle: proj ? proj.title : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    writeTasks([...tasks, created]);
    return created;
  },

  updateTask(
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
  ): DailyTaskDTO {
    const tasks = readTasks();
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Task not found');
    const projects = readProjects();
    const nextProjectId = payload.projectId !== undefined ? payload.projectId : tasks[idx].projectId;
    const proj = nextProjectId ? projects.find((p) => p.id === nextProjectId) : null;
    const updated: DailyTaskDTO = {
      ...tasks[idx],
      ...payload,
      projectId: proj ? proj.id : null,
      projectTitle: proj ? proj.title : null,
      updatedAt: new Date().toISOString(),
    };
    tasks[idx] = updated;
    writeTasks(tasks);
    return updated;
  },

  deleteTask(id: string): void {
    writeTasks(readTasks().filter((t) => t.id !== id));
  },

  addFootage(projectId: string, payload: { label: string; url: string }): FootageLinkDTO {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) throw new Error('Project not found');
    const item: FootageLinkDTO = {
      id: makeId('ft'),
      projectId,
      label: payload.label,
      url: payload.url,
      createdAt: new Date().toISOString(),
    };
    projects[idx].footageLinks.push(item);
    if (!projects[idx].rawFootageLink) projects[idx].rawFootageLink = payload.url;
    writeProjects(projects);
    return item;
  },

  deleteFootage(projectId: string, footageId: string): void {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    projects[idx].footageLinks = projects[idx].footageLinks.filter((f) => f.id !== footageId);
    writeProjects(projects);
  },

  addReference(
    projectId: string,
    payload: { title: string; url: string; creator?: string; styleNotes?: string; source?: string }
  ): ReferenceItemDTO {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) throw new Error('Project not found');
    const item: ReferenceItemDTO = {
      id: makeId('ref'),
      projectId,
      title: payload.title,
      url: payload.url,
      creator: payload.creator ?? '',
      styleNotes: payload.styleNotes ?? '',
      source: payload.source ?? 'MANUAL',
      createdAt: new Date().toISOString(),
    };
    projects[idx].references.unshift(item);
    writeProjects(projects);
    return item;
  },

  deleteReference(projectId: string, refId: string): void {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    projects[idx].references = projects[idx].references.filter((r) => r.id !== refId);
    writeProjects(projects);
  },

  addRevision(
    projectId: string,
    payload: { text: string; category?: 'CLIENT_NOTE' | 'AI_HOOK' | 'INTERNAL' }
  ): RevisionItemDTO {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) throw new Error('Project not found');
    const item: RevisionItemDTO = {
      id: makeId('rev'),
      projectId,
      text: payload.text,
      completed: false,
      category: payload.category ?? 'CLIENT_NOTE',
      createdAt: new Date().toISOString(),
    };
    projects[idx].revisions.push(item);
    writeProjects(projects);
    return item;
  },

  addRevisionsBatch(
    projectId: string,
    items: Array<{ text: string; category?: 'CLIENT_NOTE' | 'AI_HOOK' | 'INTERNAL' }>
  ): RevisionItemDTO[] {
    return items.map((it) => this.addRevision(projectId, it));
  },

  updateRevision(
    projectId: string,
    revId: string,
    payload: Partial<{ completed: boolean; text: string }>
  ): RevisionItemDTO {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) throw new Error('Project not found');
    const rIdx = projects[idx].revisions.findIndex((r) => r.id === revId);
    if (rIdx === -1) throw new Error('Revision not found');
    projects[idx].revisions[rIdx] = { ...projects[idx].revisions[rIdx], ...payload };
    writeProjects(projects);
    return projects[idx].revisions[rIdx];
  },

  deleteRevision(projectId: string, revId: string): void {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;
    projects[idx].revisions = projects[idx].revisions.filter((r) => r.id !== revId);
    writeProjects(projects);
  },

  submitPublicIntake(payload: {
    clientName: string;
    clientContact: string;
    title: string;
    videoType: VideoType;
    aspectRatio?: AspectRatio;
    deadline: string;
    rawFootageLink: string;
    referenceLinks?: string;
    notes?: string;
    lang?: AppLanguage;
  }): { trackingCode: string; project: ProjectDTO; isDemo: boolean } {
    const aspectRatio =
      payload.aspectRatio ??
      (payload.videoType === 'YOUTUBE' || payload.videoType === 'DOCUMENTARY' ? '16:9' : '9:16');
    const briefSummary =
      `• Deliver polished ${aspectRatio} ${payload.videoType.toLowerCase()} cut for ${payload.clientName}.\n` +
      (payload.notes ? `• Client notes: ${payload.notes}` : '• Apply clean pacing, color, and audio balance.');
    const project = this.createProject({
      title: payload.title,
      clientName: payload.clientName,
      clientContact: payload.clientContact,
      deadline: payload.deadline,
      videoType: payload.videoType,
      aspectRatio,
      rawFootageLink: payload.rawFootageLink,
      briefSummary,
      revisionNotes: payload.notes ?? '',
    });
    return { trackingCode: project.trackingCode, project, isDemo: true };
  },

  async parseMagicIntake(message: string, lang: AppLanguage = 'en'): Promise<MagicIntakeExtracted> {
    const todayIso = new Date().toISOString().slice(0, 10);
    const direct = await callGeminiDirect(
      `Today is ${todayIso}. Parse this message into JSON with keys title, clientName, clientContact, deadline (YYYY-MM-DD), videoType (REELS|YOUTUBE|AD|DOCUMENTARY), aspectRatio (9:16|16:9|1:1), priority (LOW|MEDIUM|HIGH|URGENT), rawFootageLink, extraFootageLinks (string[]), deliverables (string[]):\n\n${message}`,
      'You are an executive post-production producer. Return valid JSON only.' +
        (lang === 'fa' ? ' Write title and deliverables in natural Persian.' : '')
    );
    if (direct) {
      try {
        const parsed = JSON.parse(direct) as Partial<MagicIntakeExtracted>;
        const deliverables = Array.isArray(parsed.deliverables) ? parsed.deliverables : [];
        return {
          title: parsed.title || 'New Video Project',
          clientName: parsed.clientName || 'Client',
          clientContact: parsed.clientContact || '',
          deadline: parsed.deadline || todayIso,
          videoType: (parsed.videoType as VideoType) || 'REELS',
          aspectRatio: (parsed.aspectRatio as AspectRatio) || '9:16',
          priority: (parsed.priority as ProjectPriority) || 'MEDIUM',
          rawFootageLink: parsed.rawFootageLink || '',
          extraFootageLinks: Array.isArray(parsed.extraFootageLinks) ? parsed.extraFootageLinks : [],
          deliverables,
          briefSummary: deliverables.map((d) => `• ${d}`).join('\n'),
          isDemo: false,
        };
      } catch {
        // fallback below
      }
    }

    const urls = message.match(/https?:\/\/[^\s)>,]+/g) ?? [];
    const lines = message
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 6);
    const deliverables = lines.slice(0, 4);
    return {
      title: lines[0]?.slice(0, 52) || (lang === 'fa' ? 'پروژه تدوین ویدیو' : 'Client Video Edit'),
      clientName: lang === 'fa' ? 'مشتری جدید' : 'Inbound Client',
      clientContact: '',
      deadline: todayIso,
      videoType: 'REELS',
      aspectRatio: '9:16',
      priority: 'MEDIUM',
      rawFootageLink: urls[0] ?? '',
      extraFootageLinks: urls.slice(1),
      deliverables,
      briefSummary: deliverables.map((d) => `• ${d}`).join('\n'),
      isDemo: true,
    };
  },

  analyzeWorkload(
    limitPer48h: number,
    lang: AppLanguage = 'en'
  ): { conflicts: WorkloadConflictWindow[]; plan: WorkloadOptimizationPlan } {
    const projects = readProjects();
    const conflicts = computeConflictWindows(projects, limitPer48h);
    const active = projects.filter((p) => p.status !== 'DELIVERED');
    const isFa = lang === 'fa';
    return {
      conflicts,
      plan: {
        headline: isFa
          ? conflicts.length > 0
            ? `${conflicts.length} بازه تداخل ددلاین شناسایی شد`
            : 'برنامه تولید متعادل است'
          : conflicts.length > 0
            ? `${conflicts.length} deadline conflict window(s) detected`
            : 'Pipeline schedule is balanced',
        riskAssessment: isFa
          ? `تعداد ${active.length} پروژه فعال با سقف ${limitPer48h} تحویل در ۴۸ ساعت بررسی شد.`
          : `Evaluated ${active.length} active projects against ${limitPer48h} deliveries per 48h.`,
        recommendedOrder: active.map((p, idx) => ({
          projectId: p.id,
          projectTitle: p.title,
          clientName: p.clientName,
          deadline: p.deadline.slice(0, 10),
          suggestedStart: isFa ? `اولویت ${idx + 1}` : `Block ${idx + 1}`,
          rationale: isFa ? 'تدوین بر اساس نزدیک‌ترین ددلاین' : 'Prioritized by nearest deadline',
        })),
        tacticalTips: isFa
          ? ['نسخه اولیه را حداقل ۱۸ ساعت قبل از ددلاین ارسال کنید.', 'پروژه‌های هم‌فرمت را پشت سر هم تدوین کنید.']
          : ['Send rough cuts at least 18h before deadline.', 'Batch same-aspect-ratio edits together.'],
        isDemo: true,
      },
    };
  },

  async runAgentCommand(message: string, lang: AppLanguage = 'en'): Promise<AgentChatResponse> {
    const todayIso = dateKeyFromDate(new Date());
    const projects = readProjects().slice(0, 10).map((p) => ({
      id: p.id,
      title: p.title,
      clientName: p.clientName,
      deadline: p.deadline.slice(0, 10),
      status: p.status,
    }));
    const isFa = lang === 'fa' || /[\u0600-\u06FF]/.test(message);

    const direct = await callGeminiDirect(
      `Today is ${todayIso}. Projects: ${JSON.stringify(projects)}\nUser request: """${message}"""`,
      'You are CutFlow AI Agent. Return valid JSON with keys "reply" (string) and "actions" (array of {type:"CREATE_TASK",title,dateKey,priority,notes} | {type:"CREATE_PROJECT",title,clientName,deadline,videoType,aspectRatio,priority,briefSummary} | {type:"SCHEDULE_PLAN",title,totalDuration,blocks:[{label,timeRange,priority}]}).' +
        (isFa ? ' Respond in natural Persian (Farsi).' : '')
    );

    if (direct) {
      try {
        const parsed = JSON.parse(direct) as { reply?: string; actions?: AgentAction[] };
        if (parsed && typeof parsed.reply === 'string') {
          return {
            reply: parsed.reply,
            actions: Array.isArray(parsed.actions) ? parsed.actions : [],
            isDemo: false,
          };
        }
      } catch {
        // fallback below
      }
    }

    const lower = message.toLowerCase();
    if (lower.includes('پروژه') || lower.includes('project') || lower.includes('کلاینت') || lower.includes('client') || lower.includes('ریلز') || lower.includes('reel')) {
      const extracted = await this.parseMagicIntake(message, lang);
      return {
        reply: isFa
          ? `پروژه «${extracted.title}» ساخته شد و به لیست پروژه‌ها اضافه گردید.`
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

    if (lower.includes('تسک') || lower.includes('کار') || lower.includes('task') || lower.includes('todo')) {
      const cleanTitle = message.replace(/^(یه |یک )?(تسک|کار|add task|create task)\s*(بزن|بساز|اضافه کن|بگذار|for)?\s*/i, '').trim() || (isFa ? 'کار تدوین جدید' : 'New Edit Task');
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + (lower.includes('فردا') || lower.includes('tomorrow') ? 1 : 0));
      const dateKey = dateKeyFromDate(tomorrow);
      return {
        reply: isFa
          ? `تسک «${cleanTitle}» برای تاریخ ${dateKey} به لیست کارها اضافه شد.`
          : `Added task "${cleanTitle}" for ${dateKey}.`,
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
        ? 'برنامه پیشنهادی امروز را در ۳ بخش آماده کردم. با زدن دکمه «اعمال در برنامه» به لیست کارها اضافه می‌شود:'
        : 'Here is a focused 3-block edit plan. Tap Apply to Schedule to add them to your To-Do list:',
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
  },
};
