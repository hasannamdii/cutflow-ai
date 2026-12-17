export type AppLanguage = 'en' | 'fa';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export type ProjectStatus =
  | 'NEW_REQUEST'
  | 'IN_PROGRESS'
  | 'IN_REVISION'
  | 'DELIVERED';

export type ProjectPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type VideoType = 'REELS' | 'YOUTUBE' | 'AD' | 'DOCUMENTARY';

export type AspectRatio = '9:16' | '16:9' | '1:1';

export interface SubtaskItemDTO {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyTaskDTO {
  id: string;
  dateKey: string; // YYYY-MM-DD
  title: string;
  notes: string;
  completed: boolean;
  priority: TaskPriority;
  reminderDaysBefore: number | null; // 0 = same day, 1 = 1 day before, 2 = 2 days before, null = off
  reminderDismissed: boolean;
  projectId: string | null;
  projectTitle?: string | null;
  subtasks?: SubtaskItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ReminderAlertDTO {
  id: string;
  kind: 'TASK' | 'DEADLINE';
  sourceId: string;
  title: string;
  dateKey: string;
  daysUntil: number;
  reminderDaysBefore: number;
  projectId?: string | null;
  projectTitle?: string | null;
}

export interface FootageLinkDTO {
  id: string;
  projectId: string;
  label: string;
  url: string;
  createdAt: string;
}

export interface ReferenceItemDTO {
  id: string;
  projectId: string;
  title: string;
  url: string;
  creator: string;
  styleNotes: string;
  source: 'MANUAL' | 'AI_RESEARCH' | string;
  createdAt: string;
}

export interface RevisionItemDTO {
  id: string;
  projectId: string;
  text: string;
  completed: boolean;
  category: 'CLIENT_NOTE' | 'AI_HOOK' | 'INTERNAL' | string;
  createdAt: string;
}

export interface ProjectDTO {
  id: string;
  trackingCode: string;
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
  createdAt: string;
  updatedAt: string;
  footageLinks: FootageLinkDTO[];
  references: ReferenceItemDTO[];
  revisions: RevisionItemDTO[];
}

export interface MagicIntakeExtracted {
  title: string;
  clientName: string;
  clientContact: string;
  deadline: string; // YYYY-MM-DD
  videoType: VideoType;
  aspectRatio: AspectRatio;
  priority: ProjectPriority;
  rawFootageLink: string;
  extraFootageLinks: string[];
  deliverables: string[];
  briefSummary: string;
  isDemo: boolean;
}

export interface WorkloadConflictWindow {
  id: string;
  startDate: string;
  endDate: string;
  projectIds: string[];
  projectTitles: string[];
  count: number;
  severity: 'WARNING' | 'CRITICAL';
  summary: string;
}

export interface WorkloadOptimizationPlan {
  headline: string;
  riskAssessment: string;
  recommendedOrder: Array<{
    projectId: string;
    projectTitle: string;
    clientName: string;
    deadline: string;
    suggestedStart: string;
    rationale: string;
  }>;
  tacticalTips: string[];
  isDemo: boolean;
}

export type AiProviderId = 'gemini' | 'openai' | 'openrouter' | 'groq' | 'custom';

export interface UserAiConfig {
  enabled: boolean;
  provider: AiProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature: number;
}

export interface AppHealthStatus {
  ok: boolean;
  aiMode: 'LIVE' | 'DEMO';
  model?: string;
  projectCount?: number;
}

export type AgentAction =
  | {
      type: 'CREATE_TASK';
      title: string;
      dateKey: string;
      priority: TaskPriority;
      notes?: string;
      projectId?: string | null;
    }
  | {
      type: 'CREATE_PROJECT';
      title: string;
      clientName: string;
      deadline: string;
      videoType: VideoType;
      aspectRatio: AspectRatio;
      priority: ProjectPriority;
      briefSummary?: string;
      rawFootageLink?: string;
    }
  | {
      type: 'SCHEDULE_PLAN';
      title: string;
      totalDuration: string;
      blocks: Array<{ label: string; timeRange: string; priority?: TaskPriority }>;
    };

export interface AgentChatResponse {
  reply: string;
  actions: AgentAction[];
  isDemo: boolean;
}

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; shortLabel: string; dotClass: string; textClass: string }
> = {
  NEW_REQUEST: {
    label: 'New Request',
    shortLabel: 'New',
    dotClass: 'bg-indigo-400',
    textClass: 'text-indigo-300',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    shortLabel: 'Editing',
    dotClass: 'bg-sky-400',
    textClass: 'text-sky-300',
  },
  IN_REVISION: {
    label: 'In Revision',
    shortLabel: 'Revision',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-400',
  },
  DELIVERED: {
    label: 'Delivered',
    shortLabel: 'Delivered',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-400',
  },
};

export const PROJECT_PRIORITY_META: Record<
  ProjectPriority,
  { label: string; textClass: string; borderClass: string }
> = {
  LOW: {
    label: 'Low',
    textClass: 'text-[#8E95AD]',
    borderClass: 'border-[#23283B]',
  },
  MEDIUM: {
    label: 'Medium',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-500/30',
  },
  HIGH: {
    label: 'High',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-500/40',
  },
  URGENT: {
    label: 'Urgent',
    textClass: 'text-rose-400',
    borderClass: 'border-rose-500/40',
  },
};

export const VIDEO_TYPE_META: Record<VideoType, { label: string }> = {
  REELS: { label: 'Reels' },
  YOUTUBE: { label: 'YouTube' },
  AD: { label: 'Ad' },
  DOCUMENTARY: { label: 'Documentary' },
};

export const STATUS_ORDER: ProjectStatus[] = [
  'NEW_REQUEST',
  'IN_PROGRESS',
  'IN_REVISION',
  'DELIVERED',
];

export const PRIORITY_ORDER: ProjectPriority[] = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
];

export const VIDEO_TYPES: VideoType[] = [
  'REELS',
  'YOUTUBE',
  'AD',
  'DOCUMENTARY',
];

export const ASPECT_RATIOS: AspectRatio[] = ['9:16', '16:9', '1:1'];

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatShortDate(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateInputValue(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilDeadline(isoOrDate: string): number {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(isoOrDate);
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((targetStart - todayStart) / (1000 * 60 * 60 * 24));
}

export function computeConflictWindows(
  projects: ProjectDTO[],
  limitPer48h: number
): WorkloadConflictWindow[] {
  const active = projects
    .filter((p) => p.status !== 'DELIVERED')
    .map((p) => {
      const d = new Date(p.deadline);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      return { project: p, dayStart, dateKey: formatDateInputValue(p.deadline) };
    })
    .filter((item) => !Number.isNaN(item.dayStart))
    .sort((a, b) => a.dayStart - b.dayStart);

  const windows: WorkloadConflictWindow[] = [];
  const seenKeys = new Set<string>();
  const FORTY_EIGHT_HOURS = 48 * 60 * 60 * 1000;

  for (let i = 0; i < active.length; i++) {
    const start = active[i].dayStart;
    const end = start + FORTY_EIGHT_HOURS;
    const cluster = active.filter((item) => item.dayStart >= start && item.dayStart <= end);

    if (cluster.length > limitPer48h) {
      const ids = cluster.map((c) => c.project.id).sort();
      const dedupeKey = ids.join('|');
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const firstDate = cluster[0].dateKey;
      const lastDate = cluster[cluster.length - 1].dateKey;
      const hasUrgent = cluster.some(
        (c) => c.project.priority === 'URGENT' || c.project.priority === 'HIGH'
      );

      windows.push({
        id: `conflict-${i}-${firstDate}`,
        startDate: firstDate,
        endDate: lastDate,
        projectIds: ids,
        projectTitles: cluster.map((c) => c.project.title),
        count: cluster.length,
        severity: cluster.length >= limitPer48h + 2 || hasUrgent ? 'CRITICAL' : 'WARNING',
        summary:
          firstDate === lastDate
            ? `${cluster.length} deliveries stacked on ${formatShortDate(firstDate)} (limit: ${limitPer48h} per 48h)`
            : `${cluster.length} deliveries due between ${formatShortDate(firstDate)} and ${formatShortDate(lastDate)} (limit: ${limitPer48h} per 48h)`,
      });
    }
  }

  return windows;
}

export function dateKeyFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function daysUntilDateKey(dateKey: string): number {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return 999;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
  return Math.round((targetStart - todayStart) / (1000 * 60 * 60 * 24));
}

export function computeActiveReminders(
  tasks: DailyTaskDTO[],
  projects: ProjectDTO[],
  dismissedDeadlineIds: Set<string> = new Set()
): ReminderAlertDTO[] {
  const alerts: ReminderAlertDTO[] = [];

  for (const task of tasks) {
    if (task.completed || task.reminderDismissed || task.reminderDaysBefore === null) continue;
    const daysUntil = daysUntilDateKey(task.dateKey);
    // Trigger when task is within its reminder lead window (including all overdue tasks until handled)
    if (daysUntil <= task.reminderDaysBefore) {
      alerts.push({
        id: `task-${task.id}`,
        kind: 'TASK',
        sourceId: task.id,
        title: task.title,
        dateKey: task.dateKey,
        daysUntil,
        reminderDaysBefore: task.reminderDaysBefore,
        projectId: task.projectId,
        projectTitle: task.projectTitle ?? null,
      });
    }
  }

  for (const project of projects) {
    if (project.status === 'DELIVERED') continue;
    if (dismissedDeadlineIds.has(project.id)) continue;
    const dateKey = formatDateInputValue(project.deadline);
    if (!dateKey) continue;
    const daysUntil = daysUntilDateKey(dateKey);
    // Automatically remind editors 1 day before, on deadline day, and while overdue
    if (daysUntil <= 1) {
      alerts.push({
        id: `deadline-${project.id}`,
        kind: 'DEADLINE',
        sourceId: project.id,
        title: project.title,
        dateKey,
        daysUntil,
        reminderDaysBefore: 1,
        projectId: project.id,
        projectTitle: project.clientName,
      });
    }
  }

  return alerts.sort((a, b) => a.daysUntil - b.daysUntil);
}
