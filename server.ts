import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  analyzeWorkloadSchedule,
  fetchProviderModels,
  formatGeminiError,
  formatPublicIntakeBrief,
  GEMINI_MODEL,
  hasLiveGeminiKey,
  parseMagicIntake,
  runAgentCommand,
} from './src/server/ai.ts';
import {
  ensureSeedData,
  generateTrackingCode,
  prisma,
  serializeDailyTask,
  serializeProject,
} from './src/server/db.ts';
import {
  computeConflictWindows,
  isSafeHttpUrl,
  type AspectRatio,
  type VideoType,
} from './src/types.ts';

// Load local env files without overriding already-injected runtime secrets.
dotenv.config({ path: '.env.local', override: false });
dotenv.config({ path: '.env', override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const statusEnum = z.enum(['NEW_REQUEST', 'IN_PROGRESS', 'IN_REVISION', 'DELIVERED']);
const priorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
const videoTypeEnum = z.enum(['REELS', 'YOUTUBE', 'AD', 'DOCUMENTARY']);
const aspectRatioEnum = z.enum(['9:16', '16:9', '1:1']);

const optionalUrlSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || isSafeHttpUrl(val), {
    message: 'URL must start with http:// or https://',
  });

const optionalLinkOrPathSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (val) => {
      if (!val) return true;
      if (/^(javascript|data|vbscript):/i.test(val)) return false;
      return true;
    },
    { message: 'Invalid footage link or path' }
  );

const aiConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    provider: z.enum(['gemini', 'openai', 'openrouter', 'groq', 'custom']).optional(),
    apiKey: z.string().max(300).optional(),
    baseUrl: optionalUrlSchema.optional(),
    model: z.string().max(160).optional(),
    temperature: z.number().min(0).max(1.5).optional(),
  })
  .optional();

const requiredUrlSchema = z
  .string()
  .trim()
  .min(1, 'URL is required')
  .refine((val) => isSafeHttpUrl(val), {
    message: 'URL must start with http:// or https://',
  });

const createProjectSchema = z.object({
  title: z.string().trim().min(1, 'Project title is required').max(140),
  clientName: z.string().trim().min(1, 'Client name is required').max(100),
  clientContact: z.string().trim().max(120).optional().default(''),
  status: statusEnum.optional().default('NEW_REQUEST'),
  priority: priorityEnum.optional().default('MEDIUM'),
  deadline: z.string().trim().min(1, 'Deadline is required'),
  videoType: videoTypeEnum.optional().default('REELS'),
  aspectRatio: aspectRatioEnum.optional().default('9:16'),
  rawFootageLink: optionalLinkOrPathSchema.optional().default(''),
  briefSummary: z.string().max(4000).optional().default(''),
  revisionNotes: z.string().max(4000).optional().default(''),
  extraFootageLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        url: requiredUrlSchema,
      })
    )
    .optional(),
});

const updateProjectSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  clientName: z.string().trim().min(1).max(100).optional(),
  clientContact: z.string().trim().max(120).optional(),
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  deadline: z.string().trim().min(1).optional(),
  videoType: videoTypeEnum.optional(),
  aspectRatio: aspectRatioEnum.optional(),
  rawFootageLink: optionalLinkOrPathSchema.optional(),
  briefSummary: z.string().max(6000).optional(),
  revisionNotes: z.string().max(6000).optional(),
});

const publicIntakeSchema = z.object({
  clientName: z.string().trim().min(1, 'Your name is required').max(100),
  clientContact: z.string().trim().min(1, 'Email or social handle is required').max(120),
  title: z.string().trim().min(1, 'Project title is required').max(140),
  videoType: videoTypeEnum,
  aspectRatio: aspectRatioEnum.optional(),
  deadline: z.string().trim().min(1, 'Desired deadline is required'),
  rawFootageLink: requiredUrlSchema,
  referenceLinks: z.string().max(2000).optional().default(''),
  notes: z.string().max(4000).optional().default(''),
  lang: z.enum(['en', 'fa']).optional().default('en'),
});

const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const subtaskSchema = z.object({
  id: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(300),
  done: z.boolean(),
});

const createDailyTaskSchema = z.object({
  dateKey: dateKeySchema,
  title: z.string().trim().min(1, 'Task title is required').max(200),
  notes: z.string().trim().max(1000).optional().default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().default('MEDIUM'),
  reminderDaysBefore: z.number().int().min(0).max(14).nullable().optional().default(1),
  projectId: z.string().trim().nullable().optional().default(null),
  subtasks: z.array(subtaskSchema).max(50).optional().default([]),
});

const updateDailyTaskSchema = z.object({
  dateKey: dateKeySchema.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
  completed: z.boolean().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  reminderDaysBefore: z.number().int().min(0).max(14).nullable().optional(),
  reminderDismissed: z.boolean().optional(),
  projectId: z.string().trim().nullable().optional(),
  subtasks: z.array(subtaskSchema).max(50).optional(),
});

function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDeadlineDate(raw: string): Date {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    // Store at local noon so timezone offsets never shift the calendar date
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12, 0, 0, 0);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid deadline date');
  }
  return parsed;
}

function getParamId(req: Request): string {
  const raw = req.params.id;
  return Array.isArray(raw) ? raw[0] : raw;
}

function getSubParamId(req: Request, key: string): string {
  const raw = req.params[key];
  return Array.isArray(raw) ? raw[0] : raw;
}

async function createApp() {
  await ensureSeedData();

  const apiToken = (process.env.CUTFLOW_API_TOKEN ?? '').trim() || crypto.randomBytes(24).toString('hex');
  const tokenGenerated = !(process.env.CUTFLOW_API_TOKEN ?? '').trim();

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const origin = req.headers.origin;
    if (
      origin &&
      (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        origin === 'capacitor://localhost' ||
        origin === 'https://localhost')
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  function safeTokenMatch(provided: string, expected: string): boolean {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    if (
      req.path === '/health' ||
      (req.path === '/intake' && req.method === 'POST') ||
      (req.path.startsWith('/track/') && req.method === 'GET')
    ) {
      next();
      return;
    }
    const authHeader = String(req.headers.authorization ?? '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(req.headers['x-api-token'] ?? '').trim();
    const candidate = bearer || headerToken;
    if (!candidate || !safeTokenMatch(candidate, apiToken)) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  }

  function createRateLimiter(windowMs: number, maxRequests: number) {
    const hits = new Map<string, { count: number; resetAt: number }>();
    return (req: Request, res: Response, next: NextFunction) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      if (hits.size > 500) {
        for (const [k, v] of hits.entries()) {
          if (now > v.resetAt) hits.delete(k);
        }
      }
      const entry = hits.get(ip);
      if (!entry || now > entry.resetAt) {
        hits.set(ip, { count: 1, resetAt: now + windowMs });
        next();
        return;
      }
      if (entry.count >= maxRequests) {
        res.status(429).json({ error: 'Too many requests. Please try again later.' });
        return;
      }
      entry.count += 1;
      next();
    };
  }

  app.use('/api', requireAuth);
  app.use('/api/intake', createRateLimiter(60_000, 10));
  app.use('/api/ai', createRateLimiter(60_000, 20));

  // Health & AI mode check (minimal public status)
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      res.json({
        ok: true,
        aiMode: hasLiveGeminiKey() ? 'LIVE' : 'DEMO',
      });
    } catch (error) {
      console.error('[CutFlow] Health check error:', error);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // List all projects with sub-items
  app.get('/api/projects', async (_req: Request, res: Response) => {
    try {
      const projects = await prisma.project.findMany({
        orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
        include: {
          footageLinks: { orderBy: { createdAt: 'asc' } },
          references: { orderBy: { createdAt: 'desc' } },
          revisions: { orderBy: { createdAt: 'asc' } },
        },
      });
      res.json({ projects: projects.map(serializeProject) });
    } catch (error) {
      console.error('[CutFlow] Server error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get single project with full workspace relations
  app.get('/api/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = getParamId(req);
      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          footageLinks: { orderBy: { createdAt: 'asc' } },
          references: { orderBy: { createdAt: 'desc' } },
          revisions: { orderBy: { createdAt: 'asc' } },
        },
      });
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      res.json({ project: serializeProject(project) });
    } catch (error) {
      console.error('[CutFlow] Server error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Public read-only client status tracker (exposes zero internal notes or contacts)
  app.get('/api/track/:trackingCode', async (req: Request, res: Response) => {
    try {
      const code = String(req.params.trackingCode ?? '').trim();
      if (!code || code.length > 40) {
        res.status(400).json({ error: 'Invalid tracking code' });
        return;
      }
      const proj = await prisma.project.findFirst({
        where: { trackingCode: code },
        select: {
          trackingCode: true,
          title: true,
          status: true,
          deadline: true,
          videoType: true,
        },
      });
      if (!proj) {
        res.status(404).json({ error: 'Tracking code not found' });
        return;
      }
      res.json({
        project: {
          trackingCode: proj.trackingCode,
          title: proj.title,
          status: proj.status,
          deadline: proj.deadline.toISOString(),
          videoType: proj.videoType,
        },
      });
    } catch (error) {
      console.error('[CutFlow] Track error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Create project
  app.post('/api/projects', async (req: Request, res: Response) => {
    try {
      const parsed = createProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid project payload',
        });
        return;
      }
      const data = parsed.data;
      const deadlineDate = parseDeadlineDate(data.deadline);

      const footageToCreate: Array<{ label: string; url: string }> = [];
      if (data.rawFootageLink) {
        footageToCreate.push({
          label: 'Primary Raw Footage Folder',
          url: data.rawFootageLink,
        });
      }
      if (data.extraFootageLinks) {
        for (const extra of data.extraFootageLinks) {
          if (!footageToCreate.some((f) => f.url === extra.url)) {
            footageToCreate.push(extra);
          }
        }
      }

      const created = await prisma.project.create({
        data: {
          trackingCode: generateTrackingCode(),
          title: data.title,
          clientName: data.clientName,
          clientContact: data.clientContact,
          status: data.status,
          priority: data.priority,
          deadline: deadlineDate,
          videoType: data.videoType,
          aspectRatio: data.aspectRatio,
          rawFootageLink: data.rawFootageLink,
          briefSummary: data.briefSummary,
          revisionNotes: data.revisionNotes,
          footageLinks: footageToCreate.length > 0 ? { create: footageToCreate } : undefined,
        },
        include: {
          footageLinks: true,
          references: true,
          revisions: true,
        },
      });

      res.status(201).json({ project: serializeProject(created) });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // Update project
  app.patch('/api/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = getParamId(req);
      const parsed = updateProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid update payload',
        });
        return;
      }

      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }

      const data = parsed.data;
      const updateData: Record<string, unknown> = { ...data };
      if (data.deadline !== undefined) {
        updateData.deadline = parseDeadlineDate(data.deadline);
      }

      const updated = await prisma.project.update({
        where: { id },
        data: updateData,
        include: {
          footageLinks: { orderBy: { createdAt: 'asc' } },
          references: { orderBy: { createdAt: 'desc' } },
          revisions: { orderBy: { createdAt: 'asc' } },
        },
      });

      res.json({ project: serializeProject(updated) });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // Delete project
  app.delete('/api/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = getParamId(req);
      const existing = await prisma.project.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      await prisma.project.delete({ where: { id } });
      res.json({ ok: true, id });
    } catch (error) {
      console.error('[CutFlow] Server error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Footage Links CRUD
  app.post('/api/projects/:id/footage', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const schema = z.object({
        label: z.string().trim().min(1, 'Label is required').max(120),
        url: z
          .string()
          .trim()
          .min(1, 'Footage link or path is required')
          .max(1000)
          .refine((val) => !/^(javascript|data|vbscript):/i.test(val), {
            message: 'Invalid footage link or path',
          }),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid footage link' });
        return;
      }

      const item = await prisma.footageLink.create({
        data: { projectId, label: parsed.data.label, url: parsed.data.url },
      });

      const proj = await prisma.project.findUnique({ where: { id: projectId } });
      if (proj && !proj.rawFootageLink) {
        await prisma.project.update({
          where: { id: projectId },
          data: { rawFootageLink: parsed.data.url },
        });
      }

      res.status(201).json({
        footageLink: { ...item, createdAt: item.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.delete('/api/projects/:id/footage/:footageId', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const footageId = getSubParamId(req, 'footageId');
      await prisma.footageLink.deleteMany({ where: { id: footageId, projectId } });
      res.json({ ok: true, id: footageId });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // References CRUD
  app.post('/api/projects/:id/references', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const schema = z.object({
        title: z.string().trim().min(1, 'Title is required').max(160),
        url: requiredUrlSchema,
        creator: z.string().trim().max(100).optional().default(''),
        styleNotes: z.string().trim().max(1500).optional().default(''),
        source: z.enum(['MANUAL', 'AI_RESEARCH']).optional().default('MANUAL'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reference' });
        return;
      }

      const item = await prisma.referenceItem.create({
        data: {
          projectId,
          title: parsed.data.title,
          url: parsed.data.url,
          creator: parsed.data.creator,
          styleNotes: parsed.data.styleNotes,
          source: parsed.data.source,
        },
      });

      res.status(201).json({
        reference: { ...item, createdAt: item.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.delete('/api/projects/:id/references/:refId', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const refId = getSubParamId(req, 'refId');
      await prisma.referenceItem.deleteMany({ where: { id: refId, projectId } });
      res.json({ ok: true, id: refId });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // Revisions CRUD (single + batch export for AI hooks)
  app.post('/api/projects/:id/revisions', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const singleSchema = z.object({
        text: z.string().trim().min(1, 'Revision item text is required').max(500),
        category: z.enum(['CLIENT_NOTE', 'AI_HOOK', 'INTERNAL']).optional().default('CLIENT_NOTE'),
      });
      const batchSchema = z.object({
        items: z.array(singleSchema).min(1).max(10),
      });

      if (Array.isArray(req.body?.items)) {
        const parsed = batchSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid revision items' });
          return;
        }
        const created = await Promise.all(
          parsed.data.items.map((item) =>
            prisma.revisionItem.create({
              data: { projectId, text: item.text, category: item.category },
            })
          )
        );
        res.status(201).json({
          revisions: created.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        });
        return;
      }

      const parsed = singleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid revision item' });
        return;
      }

      const item = await prisma.revisionItem.create({
        data: {
          projectId,
          text: parsed.data.text,
          category: parsed.data.category,
        },
      });

      res.status(201).json({
        revision: { ...item, createdAt: item.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.patch('/api/projects/:id/revisions/:revId', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const revId = getSubParamId(req, 'revId');
      const schema = z.object({
        completed: z.boolean().optional(),
        text: z.string().trim().min(1).max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid revision update' });
        return;
      }

      const existing = await prisma.revisionItem.findFirst({
        where: { id: revId, projectId },
      });
      if (!existing) {
        res.status(404).json({ error: 'Revision item not found' });
        return;
      }

      const updated = await prisma.revisionItem.update({
        where: { id: revId },
        data: parsed.data,
      });

      res.json({
        revision: { ...updated, createdAt: updated.createdAt.toISOString() },
      });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.delete('/api/projects/:id/revisions/:revId', async (req: Request, res: Response) => {
    try {
      const projectId = getParamId(req);
      const revId = getSubParamId(req, 'revId');
      await prisma.revisionItem.deleteMany({ where: { id: revId, projectId } });
      res.json({ ok: true, id: revId });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // Public Client Intake Endpoint (No Login Required)
  app.post('/api/intake', async (req: Request, res: Response) => {
    try {
      const parsed = publicIntakeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please check your intake form fields',
        });
        return;
      }

      const data = parsed.data;
      const videoType: VideoType = data.videoType;
      const aspectRatio: AspectRatio =
        data.aspectRatio ?? (videoType === 'YOUTUBE' || videoType === 'DOCUMENTARY' ? '16:9' : '9:16');
      const deadlineDate = parseDeadlineDate(data.deadline);

      const formatted = await formatPublicIntakeBrief({
        clientName: data.clientName,
        title: data.title,
        videoType,
        aspectRatio,
        deadline: data.deadline,
        notes: data.notes,
        lang: data.lang,
      });

      const refUrls = data.referenceLinks
        .split(/[\n,\s]+/)
        .map((s) => s.trim())
        .filter((s) => isSafeHttpUrl(s))
        .slice(0, 6);

      const trackingCode = generateTrackingCode();
      const created = await prisma.project.create({
        data: {
          trackingCode,
          title: data.title,
          clientName: data.clientName,
          clientContact: data.clientContact,
          status: 'NEW_REQUEST',
          priority: 'MEDIUM',
          deadline: deadlineDate,
          videoType,
          aspectRatio,
          rawFootageLink: data.rawFootageLink,
          briefSummary: formatted.briefSummary,
          revisionNotes: data.notes ? `Client intake note: ${data.notes}` : '',
          footageLinks: {
            create: [
              {
                label: `${data.clientName} Raw Footage`,
                url: data.rawFootageLink,
              },
            ],
          },
          references:
            refUrls.length > 0
              ? {
                  create: refUrls.map((url, idx) => ({
                    title: `Client Reference #${idx + 1}`,
                    url,
                    creator: data.clientName,
                    styleNotes: 'Submitted via public client intake form.',
                    source: 'MANUAL',
                  })),
                }
              : undefined,
        },
        include: {
          footageLinks: true,
          references: true,
          revisions: true,
        },
      });

      res.status(201).json({
        trackingCode: created.trackingCode,
      });
    } catch (error) {
      console.error('[CutFlow] Public intake error:', error);
      res.status(400).json({ error: 'Unable to submit intake request' });
    }
  });

  // Daily Calendar To-Do Tasks CRUD
  app.get('/api/tasks', async (req: Request, res: Response) => {
    try {
      const dateKey = typeof req.query.dateKey === 'string' ? req.query.dateKey.trim() : undefined;
      const tasks = await prisma.dailyTask.findMany({
        where: dateKey ? { dateKey } : undefined,
        orderBy: [{ dateKey: 'asc' }, { completed: 'asc' }, { createdAt: 'asc' }],
        include: { project: { select: { title: true } } },
      });
      res.json({ tasks: tasks.map(serializeDailyTask) });
    } catch (error) {
      console.error('[CutFlow] Server error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/tasks', async (req: Request, res: Response) => {
    try {
      const parsed = createDailyTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task payload' });
        return;
      }
      const data = parsed.data;
      const projectId = data.projectId && data.projectId.length > 0 ? data.projectId : null;

      const created = await prisma.dailyTask.create({
        data: {
          dateKey: data.dateKey,
          title: data.title,
          notes: data.notes,
          priority: data.priority,
          reminderDaysBefore: data.reminderDaysBefore,
          reminderDismissed: false,
          projectId,
          subtasksJson: JSON.stringify(data.subtasks ?? []),
        },
        include: { project: { select: { title: true } } },
      });
      res.status(201).json({ task: serializeDailyTask(created) });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.patch('/api/tasks/:id', async (req: Request, res: Response) => {
    try {
      const id = getParamId(req);
      const parsed = updateDailyTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid task update' });
        return;
      }

      const existing = await prisma.dailyTask.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }

      const updateData: Record<string, unknown> = { ...parsed.data };
      if (parsed.data.subtasks !== undefined) {
        updateData.subtasksJson = JSON.stringify(parsed.data.subtasks);
        delete updateData.subtasks;
      }
      if (parsed.data.projectId !== undefined) {
        updateData.projectId =
          parsed.data.projectId && parsed.data.projectId.length > 0 ? parsed.data.projectId : null;
      }
      // If user edits reminderDaysBefore or dateKey, re-arm the reminder
      if (parsed.data.reminderDaysBefore !== undefined || parsed.data.dateKey !== undefined) {
        if (parsed.data.reminderDismissed === undefined) {
          updateData.reminderDismissed = false;
        }
      }

      const updated = await prisma.dailyTask.update({
        where: { id },
        data: updateData,
        include: { project: { select: { title: true } } },
      });
      res.json({ task: serializeDailyTask(updated) });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  app.delete('/api/tasks/:id', async (req: Request, res: Response) => {
    try {
      const id = getParamId(req);
      await prisma.dailyTask.deleteMany({ where: { id } });
      res.json({ ok: true, id });
    } catch (error) {
      console.error('[CutFlow] Server error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // AI Magic Intake (Messy Chat -> Structured JSON Preview)
  app.post('/api/ai/magic-intake', async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        message: z.string().trim().min(10, 'Paste at least a short client message to parse').max(8000),
        todayIso: z.string().trim().optional(),
        lang: z.enum(['en', 'fa']).optional().default('en'),
        aiConfig: aiConfigSchema,
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid message' });
        return;
      }

      const todayIso =
        parsed.data.todayIso && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.todayIso)
          ? parsed.data.todayIso
          : localDateKey(new Date());

      const extracted = await parseMagicIntake(
        parsed.data.message,
        todayIso,
        parsed.data.lang,
        parsed.data.aiConfig
      );
      res.json({ extracted });
    } catch (error) {
      console.error('[CutFlow AI] Magic Intake Error:', error);
      res.status(502).json({
        error: formatGeminiError(error, 'AI Magic Intake'),
      });
    }
  });

  // AI Workload Analyzer & Schedule Optimizer
  app.post('/api/ai/workload-analyze', async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        limitPer48h: z.number().int().min(1).max(10).default(2),
        todayIso: z.string().trim().optional(),
        lang: z.enum(['en', 'fa']).optional().default('en'),
      });
      const parsed = schema.safeParse(req.body ?? {});
      const limitPer48h = parsed.success ? parsed.data.limitPer48h : 2;
      const lang = parsed.success ? parsed.data.lang : 'en';
      const todayIso =
        parsed.success && parsed.data.todayIso && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.todayIso)
          ? parsed.data.todayIso
          : localDateKey(new Date());

      const rawProjects = await prisma.project.findMany({
        orderBy: { deadline: 'asc' },
        include: {
          footageLinks: true,
          references: true,
          revisions: true,
        },
      });
      const projects = rawProjects.map(serializeProject);
      const conflicts = computeConflictWindows(projects, limitPer48h);
      const plan = await analyzeWorkloadSchedule({
        projects,
        conflicts,
        limitPer48h,
        todayIso,
        lang,
      });

      res.json({ conflicts, plan });
    } catch (error) {
      console.error('[CutFlow AI] Workload Analyzer Error:', error);
      res.status(502).json({
        error: formatGeminiError(error, 'AI Workload Analyzer'),
      });
    }
  });

  // AI Models List / Connection Test
  app.post('/api/ai/models', async (req: Request, res: Response) => {
    try {
      const parsed = aiConfigSchema.safeParse(req.body?.aiConfig);
      const models = await fetchProviderModels(parsed.success ? parsed.data : undefined);
      res.json({ models });
    } catch (error) {
      console.error('[CutFlow] Request error:', error);
      res.status(400).json({ error: 'Invalid request' });
    }
  });

  // AI Agent Command Hub
  app.post('/api/ai/agent', async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        message: z.string().trim().min(2, 'Enter a command for the AI Agent').max(4000),
        history: z
          .array(
            z.object({
              role: z.enum(['user', 'assistant']),
              text: z.string().max(1500),
            })
          )
          .max(10)
          .optional()
          .default([]),
        todayIso: z.string().trim().optional(),
        lang: z.enum(['en', 'fa']).optional().default('en'),
        aiConfig: aiConfigSchema,
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid agent message' });
        return;
      }

      const todayIso =
        parsed.data.todayIso && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.todayIso)
          ? parsed.data.todayIso
          : localDateKey(new Date());

      const rawProjects = await prisma.project.findMany({
        orderBy: { deadline: 'asc' },
        include: { footageLinks: true, references: true, revisions: true },
      });

      const result = await runAgentCommand({
        message: parsed.data.message,
        history: parsed.data.history,
        todayIso,
        lang: parsed.data.lang,
        projects: rawProjects.map(serializeProject),
        aiConfig: parsed.data.aiConfig,
      });

      res.json(result);
    } catch (error) {
      console.error('[CutFlow AI] Agent Error:', error);
      res.status(502).json({
        error: formatGeminiError(error, 'AI Agent'),
      });
    }
  });

  // Return JSON 404 for unknown /api/* routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Mount Vite dev middleware in development or serve built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = fs.existsSync(path.resolve(__dirname, 'dist'))
    ? path.resolve(__dirname, 'dist')
    : path.resolve(__dirname, '../dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return { app, apiToken, tokenGenerated };
}

const PORT = Number(process.env.PORT ?? 3000);
const HOST = (process.env.HOST ?? '127.0.0.1').trim();

export async function startServer(): Promise<void> {
  const { app, apiToken, tokenGenerated } = await createApp();
  await new Promise<void>((resolve) => {
    app.listen(PORT, HOST, () => {
      console.log(
        `CutFlow AI server running on http://${HOST}:${PORT} (AI mode: ${hasLiveGeminiKey() ? 'LIVE' : 'DEMO'})`
      );
      if (tokenGenerated) {
        console.log(`CutFlow API Token (set CUTFLOW_API_TOKEN to customize): ${apiToken}`);
      }
      resolve();
    });
  });
}

if (process.env.ELECTRON_NO_AUTOSTART !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start CutFlow AI server:', err);
    process.exit(1);
  });
}
