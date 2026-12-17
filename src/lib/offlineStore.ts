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
  type SubtaskItemDTO,
  type TaskPriority,
  type VideoType,
  type WorkloadConflictWindow,
  type WorkloadOptimizationPlan,
} from '../types';
import {
  agentChatResponseSchema,
  backupBundleSchema,
  magicIntakeResponseSchema,
} from './aiSchemas';
import { getProviderMeta, readAiSettings } from './aiSettings';
import { resolveRelativeDate } from './persianDates';

const PROJECTS_KEY = 'cutflow_offline_projects_v1';
const TASKS_KEY = 'cutflow_offline_tasks_v1';
const LEGACY_SUBTASKS_KEY = 'cutflow_subtasks_v1';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeTrackingCode(): string {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `CF-${year}-${suffix}`;
}

function readJsonArraySafe<T>(key: string): T[] {
  const raw = window.localStorage.getItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error(`Invalid stored format for ${key}`);
    }
    return parsed as T[];
  } catch (err) {
    // Preserve corrupted data copy; never overwrite user data silently
    try {
      window.localStorage.setItem(`cutflow_corrupted_${key}_${Date.now()}`, raw);
    } catch {
      // ignore if quota full
    }
    throw new Error(`Corrupted local data detected in ${key}: ${(err as Error).message}`);
  }
}

function writeJsonStrict(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    throw new Error(`Storage write failed (device storage may be full): ${(err as Error).message}`);
  }
}

function readProjects(): ProjectDTO[] {
  return readJsonArraySafe<ProjectDTO>(PROJECTS_KEY);
}

function writeProjects(projects: ProjectDTO[]): void {
  writeJsonStrict(PROJECTS_KEY, projects);
}

function readTasks(): DailyTaskDTO[] {
  const tasks = readJsonArraySafe<DailyTaskDTO>(TASKS_KEY);
  // One-time non-destructive migration of legacy subtasks into task.subtasks
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_SUBTASKS_KEY);
    if (legacyRaw) {
      const legacyMap = JSON.parse(legacyRaw) as Record<string, SubtaskItemDTO[]>;
      let changed = false;
      for (const task of tasks) {
        if ((!task.subtasks || task.subtasks.length === 0) && Array.isArray(legacyMap[task.id])) {
          task.subtasks = legacyMap[task.id];
          changed = true;
        }
      }
      if (changed) writeJsonStrict(TASKS_KEY, tasks);
      window.localStorage.removeItem(LEGACY_SUBTASKS_KEY);
    }
  } catch {
    // keep existing tasks intact
  }
  return tasks;
}

function writeTasks(tasks: DailyTaskDTO[]): void {
  writeJsonStrict(TASKS_KEY, tasks);
}

async function callAiDirect(prompt: string, systemInstruction: string): Promise<string | null> {
  const cfg = readAiSettings();
  if (!cfg.enabled) return null;
  const key = cfg.apiKey.trim();
  if (!key) {
    // Gracefully fall back to Local Smart Assistant when no API key is configured
    return null;
  }

  const meta = getProviderMeta(cfg.provider);
  const baseUrl = (cfg.baseUrl.trim() || meta.defaultBaseUrl).replace(/\/+$/, '');
  const model = cfg.model.trim() || meta.presetModels[0];

  if (cfg.provider === 'gemini') {
    const res = await fetch(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: cfg.temperature },
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status}). Check your API key and model.`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    if (!text.trim()) throw new Error('Gemini returned an empty response');
    return text.trim();
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${key}`,
  };
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: cfg.temperature,
      messages: [
        { role: 'system', content: `${systemInstruction}\nAlways reply with valid JSON only.` },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`${cfg.provider} API error (${res.status}). Check your API key and model.`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('AI provider returned an empty response');
  return text.trim();
}

function normalizeDeadlineIso(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12, 0, 0, 0).toISOString();
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 3);
    fallback.setHours(12, 0, 0, 0);
    return fallback.toISOString();
  }
  return d.toISOString();
}

export const offlineStore = {
  getHealth(): AppHealthStatus {
    const projects = readProjects();
    const cfg = readAiSettings();
    return {
      ok: true,
      aiMode: cfg.enabled && cfg.apiKey.trim().length > 0 ? 'LIVE' : 'DEMO',
      model: `${cfg.model} (${cfg.provider})`,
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
    if (payload.rawFootageLink && !/^(javascript|data|vbscript):/i.test(payload.rawFootageLink.trim())) {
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

  loadFictionalSampleProject(lang: AppLanguage = 'en'): { project: ProjectDTO; task: DailyTaskDTO } {
    const isFa = lang === 'fa';
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const deadlineKey = dateKeyFromDate(d);
    const project = this.createProject({
      title: isFa ? 'نمونه: تیزر معرفی استودیو سحاب' : 'Sample: Nebula Motion Teaser',
      clientName: isFa ? 'استودیو سحاب (نمونه)' : 'Nebula Studio (Sample)',
      priority: 'HIGH',
      deadline: deadlineKey,
      videoType: 'REELS',
      aspectRatio: '9:16',
      briefSummary: isFa
        ? '• تدوین ریلز ۳۰ ثانیه‌ای با ریتم تند و زیرنویس تمیز\n• خروجی ۹:۱۶ با صدای تنظیم‌شده روی -14 LUFS'
        : '• 30s vertical cut with crisp captions\n• Export 9:16 master normalized to -14 LUFS',
    });
    const task = this.createTask({
      dateKey: dateKeyFromDate(new Date()),
      title: isFa ? 'نمونه: سینک صدا و تدوین اولیه' : 'Sample: Sync audio & rough assembly',
      priority: 'HIGH',
      reminderDaysBefore: 0,
      projectId: project.id,
      subtasks: [
        { id: makeId('sub'), text: isFa ? 'ساخت پروکسی 1080p' : 'Generate 1080p proxies', done: true },
        { id: makeId('sub'), text: isFa ? 'تنظیم رنگ نهایی' : 'Final color balance pass', done: false },
      ],
    });
    return { project, task };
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
    const tasks = readTasks();
    let changed = false;
    const nextTasks = tasks.map((t) => {
      if (t.projectId === id) {
        changed = true;
        return { ...t, projectId: null, projectTitle: null };
      }
      return t;
    });
    if (changed) writeTasks(nextTasks);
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
    subtasks?: SubtaskItemDTO[];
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
      subtasks: payload.subtasks ?? [],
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
      subtasks: SubtaskItemDTO[];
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

  exportBackupJson(): string {
    return JSON.stringify(
      {
        schemaVersion: 1,
        app: 'CutFlow AI',
        exportedAt: new Date().toISOString(),
        projects: readProjects(),
        tasks: readTasks(),
      },
      null,
      2
    );
  },

  importBackupJson(rawText: string): { projectsCount: number; tasksCount: number } {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new Error('Backup file is not valid JSON');
    }
    const validated = backupBundleSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(validated.error.issues[0]?.message ?? 'Invalid backup schema');
    }
    writeProjects(validated.data.projects as ProjectDTO[]);
    writeTasks(validated.data.tasks as DailyTaskDTO[]);
    return {
      projectsCount: validated.data.projects.length,
      tasksCount: validated.data.tasks.length,
    };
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
    const todayIso = dateKeyFromDate(new Date());
    const direct = await callAiDirect(
      `Today is ${todayIso}. Parse this message into JSON with keys title, clientName, clientContact, deadline (YYYY-MM-DD), videoType (REELS|YOUTUBE|AD|DOCUMENTARY), aspectRatio (9:16|16:9|1:1), priority (LOW|MEDIUM|HIGH|URGENT), rawFootageLink, extraFootageLinks (string[]), deliverables (string[]):\n\n${message}`,
      'You are an executive post-production producer. Return valid JSON only.' +
        (lang === 'fa' ? ' Write title and deliverables in natural Persian.' : '')
    );
    if (direct !== null) {
      const parsedJson = JSON.parse(direct);
      const validated = magicIntakeResponseSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new Error('AI returned an invalid brief structure');
      }
      const d = validated.data;
      return {
        title: d.title,
        clientName: d.clientName,
        clientContact: d.clientContact,
        deadline: d.deadline,
        videoType: d.videoType,
        aspectRatio: d.aspectRatio,
        priority: d.priority,
        rawFootageLink: isSafeHttpUrl(d.rawFootageLink) ? d.rawFootageLink : '',
        extraFootageLinks: d.extraFootageLinks.filter((u) => isSafeHttpUrl(u)),
        deliverables: d.deliverables,
        briefSummary: d.deliverables.map((x) => `• ${x}`).join('\n'),
        isDemo: false,
      };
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
      deadline: resolveRelativeDate(message, todayIso),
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

  async runAgentCommand(
    message: string,
    lang: AppLanguage = 'en',
    history: Array<{ role: 'user' | 'assistant'; text: string }> = []
  ): Promise<AgentChatResponse> {
    const todayIso = dateKeyFromDate(new Date());
    const allProjects = readProjects();
    const projects = allProjects.slice(0, 10).map((p) => ({
      id: p.id,
      title: p.title,
      clientName: p.clientName,
      deadline: p.deadline.slice(0, 10),
      status: p.status,
    }));
    const isFa = lang === 'fa' || /[\u0600-\u06FF]/.test(message);
    const historyBlock =
      history.length > 0
        ? `Recent turns:\n${history
            .slice(-10)
            .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
            .join('\n')}\n\n`
        : '';

    const direct = await callAiDirect(
      `Today is ${todayIso}. Projects: ${JSON.stringify(projects)}\n${historyBlock}User request: """${message}"""`,
      'You are CutFlow AI Agent. Return valid JSON with keys "reply" (string) and "actions" (array of {type:"CREATE_TASK",title,dateKey,priority,notes} | {type:"CREATE_PROJECT",title,clientName,deadline,videoType,aspectRatio,priority,briefSummary} | {type:"SCHEDULE_PLAN",title,totalDuration,blocks:[{label,timeRange,priority}]}).' +
        (isFa ? ' Respond in natural Persian (Farsi).' : '')
    );

    if (direct !== null) {
      const parsedJson = JSON.parse(direct);
      const validated = agentChatResponseSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new Error('AI Agent returned an invalid response structure');
      }
      return {
        reply: validated.data.reply,
        actions: validated.data.actions as AgentAction[],
        isDemo: false,
      };
    }

    // Offline-only local mode (AI disabled)
    const isQuestion =
      message.includes('؟') ||
      message.includes('?') ||
      /^(کدوم|کدام|چرا|چطور|چی|چند|آیا|which|what|who|when|how|why)\b/i.test(message.trim());

    if (isQuestion) {
      const active = allProjects
        .filter((p) => p.status !== 'DELIVERED')
        .sort((a, b) => a.deadline.localeCompare(b.deadline));
      if (active.length === 0) {
        return {
          reply: isFa ? 'پروژه فعالی ندارید.' : 'No active projects yet.',
          actions: [],
          isDemo: true,
        };
      }
      const top = active[0];
      return {
        reply: isFa
          ? `فوری‌ترین پروژه «${top.title}» با ددلاین ${top.deadline.slice(0, 10)} است.`
          : `Most urgent: "${top.title}" due ${top.deadline.slice(0, 10)}.`,
        actions: [],
        isDemo: true,
      };
    }

    const lower = message.toLowerCase();
    const wantsCreate =
      lower.includes('بساز') ||
      lower.includes('بزن') ||
      lower.includes('اضافه') ||
      lower.includes('ایجاد') ||
      lower.includes('create') ||
      lower.includes('add') ||
      lower.includes('new');

    if (wantsCreate && (lower.includes('پروژه') || lower.includes('project'))) {
      const extracted = await this.parseMagicIntake(message, lang);
      return {
        reply: isFa
          ? `پیشنهاد ساخت پروژه «${extracted.title}» آماده شد. برای ثبت تأیید کنید.`
          : `Prepared project "${extracted.title}". Confirm below to create it.`,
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

    if (wantsCreate && (lower.includes('تسک') || lower.includes('کار') || lower.includes('task') || lower.includes('todo'))) {
      const cleanTitle =
        message.replace(/^(یه |یک )?(تسک|کار|add task|create task)\s*(بزن|بساز|اضافه کن|بگذار|for)?\s*/i, '').trim() ||
        (isFa ? 'کار تدوین جدید' : 'New Edit Task');
      const dateKey = resolveRelativeDate(message, todayIso);
      return {
        reply: isFa
          ? `پیشنهاد تسک «${cleanTitle}» برای ${dateKey} آماده شد. برای ثبت تأیید کنید.`
          : `Prepared task "${cleanTitle}" for ${dateKey}. Confirm to add.`,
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
        ? 'برنامه پیشنهادی امروز در ۳ بلاک آماده شد:'
        : 'Here is a focused 3-block edit plan:',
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
