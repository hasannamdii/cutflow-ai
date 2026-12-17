import { formatDateInputValue } from '../types';
import type {
  AgentChatResponse,
  AppHealthStatus,
  AppLanguage,
  AspectRatio,
  DailyTaskDTO,
  FootageLinkDTO,
  MagicIntakeExtracted,
  ProjectDTO,
  ProjectPriority,
  ProjectStatus,
  ReferenceItemDTO,
  RevisionItemDTO,
  SubtaskItemDTO,
  TaskPriority,
  UserAiConfig,
  VideoType,
  WorkloadConflictWindow,
  WorkloadOptimizationPlan,
} from '../types';
import { fetchAvailableModels, readAiSettings } from './aiSettings';
import { offlineStore } from './offlineStore';

let cachedOfflineMode: boolean | null = null;
const SERVER_TOKEN_KEY = 'cutflow_server_token_v1';

export class UnauthorizedError extends Error {
  status = 401;
  constructor() {
    super('Unauthorized');
  }
}

export function getServerToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const hash = window.location.hash || '';
    if (hash.startsWith('#auth=')) {
      const token = decodeURIComponent(hash.slice(6)).trim();
      if (token) {
        window.sessionStorage.setItem(SERVER_TOKEN_KEY, token);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        return token;
      }
    }
    return (
      window.sessionStorage.getItem(SERVER_TOKEN_KEY) ??
      window.localStorage.getItem(SERVER_TOKEN_KEY) ??
      ''
    ).trim();
  } catch {
    return '';
  }
}

export function setServerToken(token: string, persist = true): void {
  if (typeof window === 'undefined') return;
  const clean = token.trim();
  try {
    if (clean) {
      window.sessionStorage.setItem(SERVER_TOKEN_KEY, clean);
      if (persist) window.localStorage.setItem(SERVER_TOKEN_KEY, clean);
    } else {
      window.sessionStorage.removeItem(SERVER_TOKEN_KEY);
      window.localStorage.removeItem(SERVER_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function isOfflineStandalone(): Promise<boolean> {
  if (cachedOfflineMode !== null) return cachedOfflineMode;
  if (typeof window === 'undefined') return false;

  const proto = window.location.protocol;
  const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (proto === 'file:' || proto === 'capacitor:' || win.Capacitor?.isNativePlatform?.()) {
    cachedOfflineMode = true;
    return true;
  }

  try {
    const res = await fetch('/api/health', { method: 'GET' });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      cachedOfflineMode = false;
      return false;
    }
  } catch {
    // No backend server reachable
  }
  cachedOfflineMode = true;
  return true;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getServerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    throw new UnauthorizedError();
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }
      throw new Error('Server returned an unexpected non-JSON response. Please refresh and try again.');
    }
  }

  if (!res.ok) {
    const errObj = data as { error?: unknown } | null;
    const message =
      typeof errObj?.error === 'string' ? errObj.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return (data ?? {}) as T;
}

export const api = {
  async getHealth(): Promise<AppHealthStatus> {
    if (await isOfflineStandalone()) return offlineStore.getHealth();
    return requestJson<AppHealthStatus>('/api/health');
  },

  async listProjects(): Promise<ProjectDTO[]> {
    if (await isOfflineStandalone()) return offlineStore.listProjects();
    const data = await requestJson<{ projects?: ProjectDTO[] }>('/api/projects');
    return Array.isArray(data.projects) ? data.projects.filter(Boolean) : [];
  },

  async getProject(id: string): Promise<ProjectDTO> {
    if (await isOfflineStandalone()) return offlineStore.getProject(id);
    const data = await requestJson<{ project?: ProjectDTO }>(`/api/projects/${id}`);
    if (!data.project || !data.project.id) {
      throw new Error('Project data could not be loaded');
    }
    return data.project;
  },

  async createProject(payload: {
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
  }): Promise<ProjectDTO> {
    if (await isOfflineStandalone()) return offlineStore.createProject(payload);
    const data = await requestJson<{ project: ProjectDTO }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.project;
  },

  async updateProject(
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
  ): Promise<ProjectDTO> {
    if (await isOfflineStandalone()) return offlineStore.updateProject(id, payload);
    const data = await requestJson<{ project: ProjectDTO }>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return data.project;
  },

  async deleteProject(id: string): Promise<void> {
    if (await isOfflineStandalone()) {
      offlineStore.deleteProject(id);
      return;
    }
    await requestJson<{ ok: boolean }>(`/api/projects/${id}`, {
      method: 'DELETE',
    });
  },

  async listTasks(dateKey?: string): Promise<DailyTaskDTO[]> {
    if (await isOfflineStandalone()) return offlineStore.listTasks(dateKey);
    const query = dateKey ? `?dateKey=${encodeURIComponent(dateKey)}` : '';
    const data = await requestJson<{ tasks?: DailyTaskDTO[] }>(`/api/tasks${query}`);
    return Array.isArray(data.tasks) ? data.tasks.filter(Boolean) : [];
  },

  async createTask(payload: {
    dateKey: string;
    title: string;
    notes?: string;
    priority?: TaskPriority;
    reminderDaysBefore?: number | null;
    projectId?: string | null;
    subtasks?: SubtaskItemDTO[];
  }): Promise<DailyTaskDTO> {
    if (await isOfflineStandalone()) return offlineStore.createTask(payload);
    const data = await requestJson<{ task: DailyTaskDTO }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.task;
  },

  async updateTask(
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
  ): Promise<DailyTaskDTO> {
    if (await isOfflineStandalone()) return offlineStore.updateTask(id, payload);
    const data = await requestJson<{ task: DailyTaskDTO }>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return data.task;
  },

  async deleteTask(id: string): Promise<void> {
    if (await isOfflineStandalone()) {
      offlineStore.deleteTask(id);
      return;
    }
    await requestJson<{ ok: boolean }>(`/api/tasks/${id}`, {
      method: 'DELETE',
    });
  },

  async addFootageLink(
    projectId: string,
    payload: { label: string; url: string }
  ): Promise<FootageLinkDTO> {
    if (await isOfflineStandalone()) return offlineStore.addFootage(projectId, payload);
    const data = await requestJson<{ footageLink: FootageLinkDTO }>(
      `/api/projects/${projectId}/footage`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return data.footageLink;
  },

  async deleteFootageLink(projectId: string, footageId: string): Promise<void> {
    if (await isOfflineStandalone()) {
      offlineStore.deleteFootage(projectId, footageId);
      return;
    }
    await requestJson<{ ok: boolean }>(`/api/projects/${projectId}/footage/${footageId}`, {
      method: 'DELETE',
    });
  },

  async addReference(
    projectId: string,
    payload: {
      title: string;
      url: string;
      creator?: string;
      styleNotes?: string;
      source?: 'MANUAL' | 'AI_RESEARCH';
    }
  ): Promise<ReferenceItemDTO> {
    if (await isOfflineStandalone()) return offlineStore.addReference(projectId, payload);
    const data = await requestJson<{ reference: ReferenceItemDTO }>(
      `/api/projects/${projectId}/references`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return data.reference;
  },

  async deleteReference(projectId: string, refId: string): Promise<void> {
    if (await isOfflineStandalone()) {
      offlineStore.deleteReference(projectId, refId);
      return;
    }
    await requestJson<{ ok: boolean }>(`/api/projects/${projectId}/references/${refId}`, {
      method: 'DELETE',
    });
  },

  async addRevision(
    projectId: string,
    payload: { text: string; category?: 'CLIENT_NOTE' | 'AI_HOOK' | 'INTERNAL' }
  ): Promise<RevisionItemDTO> {
    if (await isOfflineStandalone()) return offlineStore.addRevision(projectId, payload);
    const data = await requestJson<{ revision: RevisionItemDTO }>(
      `/api/projects/${projectId}/revisions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return data.revision;
  },

  async addRevisionsBatch(
    projectId: string,
    items: Array<{ text: string; category?: 'CLIENT_NOTE' | 'AI_HOOK' | 'INTERNAL' }>
  ): Promise<RevisionItemDTO[]> {
    if (await isOfflineStandalone()) return offlineStore.addRevisionsBatch(projectId, items);
    const data = await requestJson<{ revisions: RevisionItemDTO[] }>(
      `/api/projects/${projectId}/revisions`,
      {
        method: 'POST',
        body: JSON.stringify({ items }),
      }
    );
    return data.revisions;
  },

  async toggleRevision(
    projectId: string,
    revId: string,
    completed: boolean
  ): Promise<RevisionItemDTO> {
    if (await isOfflineStandalone()) return offlineStore.updateRevision(projectId, revId, { completed });
    const data = await requestJson<{ revision: RevisionItemDTO }>(
      `/api/projects/${projectId}/revisions/${revId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      }
    );
    return data.revision;
  },

  async deleteRevision(projectId: string, revId: string): Promise<void> {
    if (await isOfflineStandalone()) {
      offlineStore.deleteRevision(projectId, revId);
      return;
    }
    await requestJson<{ ok: boolean }>(`/api/projects/${projectId}/revisions/${revId}`, {
      method: 'DELETE',
    });
  },

  async submitPublicIntake(payload: {
    clientName: string;
    clientContact: string;
    title: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    deadline: string;
    rawFootageLink: string;
    referenceLinks: string;
    notes: string;
    lang?: AppLanguage;
  }): Promise<{ trackingCode: string; project?: ProjectDTO; isDemo?: boolean }> {
    if (await isOfflineStandalone()) return offlineStore.submitPublicIntake(payload);
    return requestJson<{ trackingCode: string }>('/api/intake', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async parseMagicIntake(message: string, lang: AppLanguage = 'en'): Promise<MagicIntakeExtracted> {
    if (await isOfflineStandalone()) return offlineStore.parseMagicIntake(message, lang);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const aiConfig = readAiSettings();
    const data = await requestJson<{ extracted: MagicIntakeExtracted }>('/api/ai/magic-intake', {
      method: 'POST',
      body: JSON.stringify({ message, todayIso, lang, aiConfig }),
    });
    return data.extracted;
  },

  async analyzeWorkload(
    limitPer48h: number,
    lang: AppLanguage = 'en'
  ): Promise<{ conflicts: WorkloadConflictWindow[]; plan: WorkloadOptimizationPlan }> {
    if (await isOfflineStandalone()) return offlineStore.analyzeWorkload(limitPer48h, lang);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    return requestJson<{ conflicts: WorkloadConflictWindow[]; plan: WorkloadOptimizationPlan }>(
      '/api/ai/workload-analyze',
      {
        method: 'POST',
        body: JSON.stringify({ limitPer48h, todayIso, lang }),
      }
    );
  },

  async fetchAiModels(config: UserAiConfig): Promise<string[]> {
    if (await isOfflineStandalone()) {
      return fetchAvailableModels(config);
    }
    try {
      const data = await requestJson<{ models?: string[] }>('/api/ai/models', {
        method: 'POST',
        body: JSON.stringify({ aiConfig: config }),
      });
      return Array.isArray(data.models) ? data.models : [];
    } catch {
      return fetchAvailableModels(config);
    }
  },

  async runAgentCommand(
    message: string,
    lang: AppLanguage = 'en',
    history: Array<{ role: 'user' | 'assistant'; text: string }> = []
  ): Promise<AgentChatResponse> {
    if (await isOfflineStandalone()) return offlineStore.runAgentCommand(message, lang, history);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const aiConfig = readAiSettings();
    return requestJson<AgentChatResponse>('/api/ai/agent', {
      method: 'POST',
      body: JSON.stringify({ message, history, todayIso, lang, aiConfig }),
    });
  },
  async loadSampleProject(lang: AppLanguage = 'en'): Promise<{ project: ProjectDTO; task: DailyTaskDTO }> {
    if (await isOfflineStandalone()) {
      return offlineStore.loadFictionalSampleProject(lang);
    }
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const deadline = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isFa = lang === 'fa';
    const project = await this.createProject({
      title: isFa ? 'نمونه: تیزر معرفی استودیو سحاب' : 'Sample: Nebula Motion Teaser',
      clientName: isFa ? 'استودیو سحاب (نمونه)' : 'Nebula Studio (Sample)',
      priority: 'HIGH',
      deadline,
      videoType: 'REELS',
      aspectRatio: '9:16',
      briefSummary: isFa
        ? '• تدوین ریلز ۳۰ ثانیه‌ای با ریتم تند و زیرنویس تمیز'
        : '• 30s vertical cut with crisp captions',
    });
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const task = await this.createTask({
      dateKey: todayKey,
      title: isFa ? 'نمونه: سینک صدا و تدوین اولیه' : 'Sample: Sync audio & rough assembly',
      priority: 'HIGH',
      reminderDaysBefore: 0,
      projectId: project.id,
      subtasks: [
        { id: 'sub_sample_1', text: isFa ? 'ساخت پروکسی 1080p' : 'Generate 1080p proxies', done: true },
        { id: 'sub_sample_2', text: isFa ? 'تنظیم رنگ نهایی' : 'Final color balance pass', done: false },
      ],
    });
    return { project, task };
  },

  async exportBackup(): Promise<string> {
    if (await isOfflineStandalone()) {
      return offlineStore.exportBackupJson();
    }
    const [projects, tasks] = await Promise.all([this.listProjects(), this.listTasks()]);
    return JSON.stringify(
      {
        schemaVersion: 1,
        app: 'CutFlow AI',
        exportedAt: new Date().toISOString(),
        projects,
        tasks,
      },
      null,
      2
    );
  },

  async importBackup(rawJson: string): Promise<{ projectsCount: number; tasksCount: number }> {
    if (await isOfflineStandalone()) {
      return offlineStore.importBackupJson(rawJson);
    }
    // Validate with Zod before importing into server too
    const { backupBundleSchema } = await import('./aiSchemas');
    const parsed = backupBundleSchema.parse(JSON.parse(rawJson));
    const existing = await this.listProjects();
    const existingTasks = await this.listTasks();
    const idMap = new Map<string, string>();
    let createdProjects = 0;
    for (const p of parsed.projects) {
      const pDeadline = formatDateInputValue(p.deadline);
      const dup = existing.find(
        (e) => e.title === p.title && formatDateInputValue(e.deadline) === pDeadline
      );
      if (dup) {
        idMap.set(p.id, dup.id);
        continue;
      }
      const created = await this.createProject({
        title: p.title,
        clientName: p.clientName,
        clientContact: p.clientContact,
        status: p.status,
        priority: p.priority,
        deadline: pDeadline,
        videoType: p.videoType,
        aspectRatio: p.aspectRatio,
        rawFootageLink: p.rawFootageLink,
        briefSummary: p.briefSummary,
        revisionNotes: p.revisionNotes,
      });
      idMap.set(p.id, created.id);
      createdProjects += 1;
    }
    let createdTasks = 0;
    for (const t of parsed.tasks) {
      const dupTask = existingTasks.find(
        (et) => et.title === t.title && et.dateKey === t.dateKey
      );
      if (dupTask) continue;
      await this.createTask({
        dateKey: t.dateKey,
        title: t.title,
        notes: t.notes,
        priority: t.priority,
        reminderDaysBefore: t.reminderDaysBefore,
        projectId: t.projectId ? idMap.get(t.projectId) ?? null : null,
        subtasks: t.subtasks,
      });
      createdTasks += 1;
    }
    return { projectsCount: createdProjects, tasksCount: createdTasks };
  },
};
