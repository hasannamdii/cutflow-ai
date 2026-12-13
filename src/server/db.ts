import { PrismaClient } from '@prisma/client';
import {
  dateKeyFromDate,
  type AspectRatio,
  type DailyTaskDTO,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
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
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `CF-${year}-${suffix}`;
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
  createdAt: Date;
  updatedAt: Date;
  project?: { title: string } | null;
}): DailyTaskDTO {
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
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

function addDaysFromToday(days: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 17, 0, 0, 0);
}

async function ensureDailyTaskSeed(): Promise<void> {
  const taskCount = await prisma.dailyTask.count();
  if (taskCount > 0) return;

  const firstProject = await prisma.project.findFirst({ orderBy: { createdAt: 'asc' } });
  const todayKey = dateKeyFromDate(addDaysFromToday(0));
  const tomorrowKey = dateKeyFromDate(addDaysFromToday(1));
  const inTwoDaysKey = dateKeyFromDate(addDaysFromToday(2));

  await prisma.dailyTask.createMany({
    data: [
      {
        dateKey: todayKey,
        title: 'Sync RED 120fps proxies & build rough assembly',
        notes: 'Check audio scratch track alignment before beat-cut pass.',
        completed: false,
        priority: 'HIGH',
        reminderDaysBefore: 0,
        reminderDismissed: false,
        projectId: firstProject?.id ?? null,
      },
      {
        dateKey: tomorrowKey,
        title: 'Send Frame.io rough cut link to client for review',
        notes: 'Export 1080p H.264 watermarked preview + caption safe-zone check.',
        completed: false,
        priority: 'HIGH',
        reminderDaysBefore: 1,
        reminderDismissed: false,
        projectId: firstProject?.id ?? null,
      },
      {
        dateKey: inTwoDaysKey,
        title: 'Archive final ProRes master & invoice client',
        notes: 'Verify -14 LUFS loudness and upload clean + captioned masters.',
        completed: false,
        priority: 'MEDIUM',
        reminderDaysBefore: 1,
        reminderDismissed: false,
        projectId: null,
      },
    ],
  });
}

export async function ensureSeedData(): Promise<void> {
  const existingCount = await prisma.project.count();
  if (existingCount > 0) {
    await ensureDailyTaskSeed();
    return;
  }

  await prisma.project.create({
    data: {
      trackingCode: 'CF-2026-1042',
      title: 'Launch Reel: AeroPulse Carbon Runner',
      clientName: 'Veloce Athletics',
      clientContact: 'maya@veloceathletics.co',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      deadline: addDaysFromToday(2),
      videoType: 'REELS',
      aspectRatio: '9:16',
      rawFootageLink: 'https://drive.google.com/drive/folders/veloce-aeropulse-raw-4k',
      briefSummary:
        '• Deliver a 42-second vertical launch reel showcasing the AeroPulse carbon-plate midsole flex in 120fps.\n' +
        '• Open with a 2-second kinetic cold open on the track starting blocks before dropping into percussion-synced stride cuts.\n' +
        '• Use clean bold white captions inside Instagram safe zones and close on the matte obsidian end-card with drop date.',
      revisionNotes:
        'Keep grade cool and crisp—avoid warm orange skin shifts under stadium floodlights. Prioritize footstrike risers at 0:04 and 0:18.',
      footageLinks: {
        create: [
          {
            label: 'A-Cam RED Komodo 120fps Track Takes',
            url: 'https://drive.google.com/drive/folders/veloce-aeropulse-raw-4k',
          },
          {
            label: 'Studio Macro Product Packshots + Logo Stings',
            url: 'https://frame.io/presentations/veloce-packshots-v2',
          },
        ],
      },
      references: {
        create: [
          {
            title: 'Nike Vaporfly Kinetic Stride Cutdown',
            url: 'https://www.instagram.com/nikerunning/',
            creator: 'Nike Running Creative',
            styleNotes: 'Match-cut heel strikes across three surfaces with sub-bass riser on each transition.',
            source: 'MANUAL',
          },
          {
            title: 'Daniel Schiffer Speed-Ramp Product Flow',
            url: 'https://www.youtube.com/@DanielSchiffer',
            creator: 'Daniel Schiffer',
            styleNotes: 'Whip-pan transitions paired with directional whoosh SFX at -6dB under track.',
            source: 'MANUAL',
          },
        ],
      },
      revisions: {
        create: [
          {
            text: 'Trim intro cold open to 2.2s before first beat drop',
            completed: true,
            category: 'CLIENT_NOTE',
          },
          {
            text: 'Lift shadows +8% on macro carbon plate shot at 0:14',
            completed: false,
            category: 'CLIENT_NOTE',
          },
          {
            text: 'Swap final CTA copy to "Drops Friday 9AM EST" in safe-zone grid',
            completed: false,
            category: 'CLIENT_NOTE',
          },
        ],
      },
    },
  });

  await prisma.project.create({
    data: {
      trackingCode: 'CF-2026-1048',
      title: 'Founder Documentary: Inside Zero-Latency Audio',
      clientName: 'Kestrel Acoustics',
      clientContact: 'devon@kestrel.audio',
      status: 'IN_REVISION',
      priority: 'HIGH',
      deadline: addDaysFromToday(3),
      videoType: 'YOUTUBE',
      aspectRatio: '16:9',
      rawFootageLink: 'https://frame.io/presentations/kestrel-doc-a-cam-b-cam',
      briefSummary:
        '• Edit an 11-minute YouTube mini-documentary following Kestrel Acoustics through their anechoic chamber prototype test.\n' +
        '• Balance A-cam founder interviews with macro soldering B-roll and subtle oscilloscope screen-captures.\n' +
        '• Deliver master 4K ProRes 422 + H.264 YouTube upload with chapter markers at 0:00, 1:45, 5:10, and 8:30.',
      revisionNotes:
        'Client loved Act 1 pacing. Wants tighter dialogue trims between 4:20 and 6:00 and slightly warmer LUT on chamber shots.',
      footageLinks: {
        create: [
          {
            label: 'FX6 Interview A-Cam & B-Cam Synced Multicam',
            url: 'https://frame.io/presentations/kestrel-doc-a-cam-b-cam',
          },
          {
            label: 'Anechoic Chamber Ambience Stems (24-bit WAV)',
            url: 'https://drive.google.com/drive/folders/kestrel-audio-stems',
          },
        ],
      },
      references: {
        create: [
          {
            title: 'Teenage Engineering Industrial Craft Mini-Doc',
            url: 'https://www.youtube.com/@teenageengineering',
            creator: 'Teenage Engineering',
            styleNotes: 'Unhurried macro frames of brushed aluminum and physical switches paired with dry room tone.',
            source: 'MANUAL',
          },
        ],
      },
      revisions: {
        create: [
          {
            text: 'Normalize founder lavalier mic to -14 LUFS across Act 2',
            completed: true,
            category: 'CLIENT_NOTE',
          },
          {
            text: 'Tighten pauses between 04:20 and 06:00 by ~25 seconds',
            completed: false,
            category: 'CLIENT_NOTE',
          },
          {
            text: 'Add clean lower-third title card for Chief Acoustic Engineer at 02:18',
            completed: false,
            category: 'CLIENT_NOTE',
          },
        ],
      },
    },
  });

  await prisma.project.create({
    data: {
      trackingCode: 'CF-2026-1055',
      title: 'Q4 Paid Social Cutdowns (3x Hooks)',
      clientName: 'Solis Roasters',
      clientContact: '@solisroasters',
      status: 'NEW_REQUEST',
      priority: 'HIGH',
      deadline: addDaysFromToday(3),
      videoType: 'AD',
      aspectRatio: '9:16',
      rawFootageLink: 'https://dropbox.com/sh/solis-espresso-macro-takes',
      briefSummary:
        '• Produce three 20-second Meta/TikTok performance ads sharing one core middle section with 3 unique 3-second hooks.\n' +
        '• Emphasize golden crema pull shots, grinder ASMR sound design, and subscription offer end-slate.\n' +
        '• Export clean + captioned versions of all 3 variants in 1080x1920 H.264.',
      revisionNotes:
        'Brand prefers crisp cream-white captions with subtle drop shadow—no neon highlight boxes.',
      footageLinks: {
        create: [
          {
            label: 'Dropbox: Espresso Macro & Barista UGC Selects',
            url: 'https://dropbox.com/sh/solis-espresso-macro-takes',
          },
        ],
      },
      references: {
        create: [
          {
            title: 'Fellow Products Sensory Pour-Over Ad',
            url: 'https://www.instagram.com/fellowproducts/',
            creator: 'Fellow Products',
            styleNotes: 'ASMR grinder/steamer audio upfront for 1.5s before voiceover enters.',
            source: 'MANUAL',
          },
        ],
      },
      revisions: {
        create: [
          {
            text: 'Build 3 distinct 3-second hook openers (ASMR pour, Price-per-cup stat, Crema macro)',
            completed: false,
            category: 'INTERNAL',
          },
          {
            text: 'Verify Meta Reels bottom-right UI safe margin on offer end-slate',
            completed: false,
            category: 'CLIENT_NOTE',
          },
        ],
      },
    },
  });

  await ensureDailyTaskSeed();
}
