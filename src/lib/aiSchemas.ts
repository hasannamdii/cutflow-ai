import { z } from 'zod';

export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export const projectPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
export const projectStatusSchema = z.enum([
  'NEW_REQUEST',
  'IN_PROGRESS',
  'IN_REVISION',
  'DELIVERED',
]);
export const videoTypeSchema = z.enum(['REELS', 'YOUTUBE', 'AD', 'DOCUMENTARY']);
export const aspectRatioSchema = z.enum(['9:16', '16:9', '1:1']);
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const agentActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('CREATE_TASK'),
    title: z.string().trim().min(1).max(200),
    dateKey: isoDateSchema,
    priority: taskPrioritySchema.default('MEDIUM'),
    notes: z.string().max(1000).optional(),
    projectId: z.string().nullable().optional(),
  }),
  z.object({
    type: z.literal('CREATE_PROJECT'),
    title: z.string().trim().min(1).max(140),
    clientName: z.string().trim().min(1).max(100),
    deadline: isoDateSchema,
    videoType: videoTypeSchema.default('REELS'),
    aspectRatio: aspectRatioSchema.default('9:16'),
    priority: projectPrioritySchema.default('MEDIUM'),
    briefSummary: z.string().max(4000).optional(),
    rawFootageLink: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal('SCHEDULE_PLAN'),
    title: z.string().trim().min(1).max(140),
    totalDuration: z.string().trim().min(1).max(40),
    blocks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(160),
          timeRange: z.string().trim().min(1).max(40),
          priority: taskPrioritySchema.optional(),
        })
      )
      .min(1)
      .max(12),
  }),
]);

export const agentChatResponseSchema = z.object({
  reply: z.string().trim().min(1).max(4000),
  actions: z.array(agentActionSchema).max(10).default([]),
});

export const magicIntakeResponseSchema = z.object({
  title: z.string().trim().min(1).max(140),
  clientName: z.string().trim().min(1).max(100),
  clientContact: z.string().max(120).optional().default(''),
  deadline: isoDateSchema,
  videoType: videoTypeSchema.default('REELS'),
  aspectRatio: aspectRatioSchema.default('9:16'),
  priority: projectPrioritySchema.default('MEDIUM'),
  rawFootageLink: z.string().max(500).optional().default(''),
  extraFootageLinks: z.array(z.string().max(500)).optional().default([]),
  deliverables: z.array(z.string().max(500)).optional().default([]),
});

const subtaskSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1).max(300),
  done: z.boolean(),
});

export const backupProjectSchema = z.object({
  id: z.string().min(1),
  trackingCode: z.string().min(1),
  title: z.string().min(1),
  clientName: z.string().min(1),
  clientContact: z.string().default(''),
  status: projectStatusSchema.default('NEW_REQUEST'),
  priority: projectPrioritySchema.default('MEDIUM'),
  deadline: z.string().min(1),
  videoType: videoTypeSchema.default('REELS'),
  aspectRatio: aspectRatioSchema.default('9:16'),
  rawFootageLink: z.string().default(''),
  briefSummary: z.string().default(''),
  revisionNotes: z.string().default(''),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  footageLinks: z.array(z.any()).default([]),
  references: z.array(z.any()).default([]),
  revisions: z.array(z.any()).default([]),
});

export const backupTaskSchema = z.object({
  id: z.string().min(1),
  dateKey: isoDateSchema,
  title: z.string().min(1),
  notes: z.string().default(''),
  completed: z.boolean().default(false),
  priority: taskPrioritySchema.default('MEDIUM'),
  reminderDaysBefore: z.number().int().min(0).max(14).nullable().default(1),
  reminderDismissed: z.boolean().default(false),
  projectId: z.string().nullable().default(null),
  projectTitle: z.string().nullable().optional(),
  subtasks: z.array(subtaskSchema).optional().default([]),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const backupBundleSchema = z.object({
  schemaVersion: z.number().int().min(1).optional().default(1),
  app: z.literal('CutFlow AI'),
  exportedAt: z.string().min(1),
  projects: z.array(backupProjectSchema),
  tasks: z.array(backupTaskSchema),
});
