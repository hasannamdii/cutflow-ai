import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import {
  dateKeyFromDate,
  type AspectRatio,
  type DailyTaskDTO,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
  type SubtaskItemDTO,
  type TaskPriority,
  type VideoType,
} from '../types.ts';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export function generateTrackingCode(): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CF-${year}-${rand}`;
}

export function serializeProject(
  project: {
    id: string;
    trackingCode: string;
    title: string;
    clientName: string;
    clientContact: string;
    status: string;
    priority: string;
    deadline: Date;
    videoType: string;
    aspectRatio: string;
    rawFootageLink: string;
    briefSummary: string;
    revisionNotes: string;
    createdAt: Date;
    updatedAt: Date;
    footageLinks?: Array<{
      id: string;
      projectId: string;
      label: string;
      url: string;
      createdAt: Date;
    }>;
    references?: Array<{
      id: string;
      projectId: string;
      title: string;
      url: string;
      creator: string;
      styleNotes: string;
      source: string;
      createdAt: Date;
    }>;
    revisions?: Array<{
      id: string;
      projectId: string;
      text: string;
      completed: boolean;
      category: string;
      createdAt: Date;
    }>;
  }
): ProjectDTO {
  return {
    id: project.id,
    trackingCode: project.trackingCode,
    title: project.title,
    clientName: project.clientName,
    clientContact: project.clientContact,
    status: project.status as ProjectStatus,
    priority: project.priority as ProjectPriority,
    deadline: project.deadline.toISOString(),
    videoType: project.videoType as VideoType,
    aspectRatio: project.aspectRatio as AspectRatio,
    rawFootageLink: project.rawFootageLink,
    briefSummary: project.briefSummary,
    revisionNotes: project.revisionNotes,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    footageLinks: (project.footageLinks ?? []).map((f) => ({
      id: f.id,
      projectId: f.projectId,
      label: f.label,
      url: f.url,
      createdAt: f.createdAt.toISOString(),
    })),
    references: (project.references ?? []).map((r) => ({
      id: r.id,
      projectId: r.projectId,
      title: r.title,
      url: r.url,
      creator: r.creator,
      styleNotes: r.styleNotes,
      source: r.source,
      createdAt: r.createdAt.toISOString(),
    })),
    revisions: (project.revisions ?? []).map((rev) => ({
      id: rev.id,
      projectId: rev.projectId,
      text: rev.text,
      completed: rev.completed,
      category: rev.category,
      createdAt: rev.createdAt.toISOString(),
    })),
  };
}

export function serializeDailyTask(task: {
  id: string;
  dateKey: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: string;
  reminderDaysBefore: number | null;
  reminderDismissed: boolean;
  projectId: string | null;
  subtasksJson?: string;
  createdAt: Date;
  updatedAt: Date;
  project?: { title: string } | null;
}): DailyTaskDTO {
  let subtasks: SubtaskItemDTO[] = [];
  if (task.subtasksJson) {
    try {
      const parsed = JSON.parse(task.subtasksJson);
      if (Array.isArray(parsed)) subtasks = parsed;
    } catch {
      subtasks = [];
    }
  }
  return {
    id: task.id,
    dateKey: task.dateKey,
    title: task.title,
    notes: task.notes,
    completed: task.completed,
    priority: (task.priority as TaskPriority) || 'MEDIUM',
    reminderDaysBefore: task.reminderDaysBefore,
    reminderDismissed: task.reminderDismissed,
    projectId: task.projectId,
    projectTitle: task.project?.title ?? null,
    subtasks,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export async function ensureSeedData(): Promise<void> {
  // Ensure SQLite tables exist on fresh Electron/desktop installations without requiring CLI prisma db push
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Project" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "trackingCode" TEXT NOT NULL UNIQUE,
      "title" TEXT NOT NULL,
      "clientName" TEXT NOT NULL,
      "clientContact" TEXT NOT NULL DEFAULT '',
      "status" TEXT NOT NULL DEFAULT 'NEW_REQUEST',
      "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
      "deadline" DATETIME NOT NULL,
      "videoType" TEXT NOT NULL DEFAULT 'REELS',
      "aspectRatio" TEXT NOT NULL DEFAULT '9:16',
      "rawFootageLink" TEXT NOT NULL DEFAULT '',
      "briefSummary" TEXT NOT NULL DEFAULT '',
      "revisionNotes" TEXT NOT NULL DEFAULT '',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "FootageLink" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "projectId" TEXT NOT NULL,
      "label" TEXT NOT NULL,
      "url" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "FootageLink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ReferenceItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "projectId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "url" TEXT NOT NULL,
      "creator" TEXT NOT NULL DEFAULT '',
      "styleNotes" TEXT NOT NULL DEFAULT '',
      "source" TEXT NOT NULL DEFAULT 'MANUAL',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ReferenceItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "RevisionItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "projectId" TEXT NOT NULL,
      "text" TEXT NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'CLIENT_NOTE',
      "completed" BOOLEAN NOT NULL DEFAULT false,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "RevisionItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ResearchRun" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "projectId" TEXT NOT NULL,
      "platform" TEXT NOT NULL,
      "nicheQuery" TEXT NOT NULL,
      "hooksJson" TEXT NOT NULL,
      "editingStyleJson" TEXT NOT NULL,
      "referencesJson" TEXT NOT NULL,
      "groundingSourcesJson" TEXT NOT NULL DEFAULT '[]',
      "isDemo" BOOLEAN NOT NULL DEFAULT false,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ResearchRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "DailyTask" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "dateKey" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "notes" TEXT NOT NULL DEFAULT '',
      "completed" BOOLEAN NOT NULL DEFAULT false,
      "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
      "reminderDaysBefore" INTEGER,
      "reminderDismissed" BOOLEAN NOT NULL DEFAULT false,
      "projectId" TEXT,
      "subtasksJson" TEXT NOT NULL DEFAULT '[]',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      CONSTRAINT "DailyTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )
  `);
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "RevisionItem" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'CLIENT_NOTE'`
    );
  } catch {
    // Column already exists
  }
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "DailyTask" ADD COLUMN "subtasksJson" TEXT NOT NULL DEFAULT '[]'`
    );
  } catch {
    // Column already exists
  }
}
