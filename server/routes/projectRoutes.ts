import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import {
  buildProjectSummary,
  buildWorkspaceData,
  computeCompletionCheck,
  createProjectRecord,
  deleteOwnedProject,
  getDb,
  getOwnedProject,
  logProgress,
  persistDb,
} from '../store.ts';

export const projectRouter = Router();
projectRouter.use(requireAuth);

const PROJECT_TYPES = [
  'algorithm',
  'data_structure',
  'math_logic',
  'string_processing',
  'control_flow',
  'general',
] as const;

const CreateProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters.').max(100),
  description: z.string().trim().max(400).default(''),
  problemStatement: z.string().trim().max(4000).default(''),
  type: z.enum(PROJECT_TYPES).default('algorithm'),
});

const UpdateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(400).optional(),
  problemStatement: z.string().trim().max(4000).optional(),
  type: z.enum(PROJECT_TYPES).optional(),
  status: z.enum(['active', 'archived']).optional(),
  completionCriteria: z
    .object({
      requireApprovedLogic: z.boolean(),
      requirePassingTests: z.boolean(),
      requireNoOpenCriticalIssues: z.boolean(),
    })
    .optional(),
});

projectRouter.get('/', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const type = typeof req.query.type === 'string' ? req.query.type : 'all';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'updated_desc';

  let list = getDb()
    .projects.filter((p) => p.ownerId === ownerId)
    .map(buildProjectSummary);

  if (status !== 'all') {
    list = list.filter((p) => p.status === status);
  }
  if (type !== 'all') {
    list = list.filter((p) => p.type === type);
  }
  if (search) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.problemStatement.toLowerCase().includes(search),
    );
  }

  switch (sort) {
    case 'name_asc':
      list.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'created_desc':
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    case 'progress_desc':
      list.sort((a, b) => b.progressPercent - a.progressPercent);
      break;
    case 'opened_desc':
      list.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
      break;
    default:
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      break;
  }

  res.json({ projects: list });
});

projectRouter.post('/', (req: AuthenticatedRequest, res) => {
  const parsed = CreateProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid project payload.' });
    return;
  }
  const project = createProjectRecord({
    ownerId: req.user!.id,
    name: parsed.data.name,
    description: parsed.data.description,
    problemStatement: parsed.data.problemStatement,
    type: parsed.data.type,
  });
  res.status(201).json({
    project: buildProjectSummary(project),
    workspace: buildWorkspaceData(project),
  });
});

projectRouter.get('/:id', (req: AuthenticatedRequest, res) => {
  const project = getOwnedProject(String(req.params.id), req.user!.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  project.lastOpenedAt = new Date().toISOString();
  persistDb();
  res.json(buildWorkspaceData(project));
});

projectRouter.patch('/:id', (req: AuthenticatedRequest, res) => {
  const project = getOwnedProject(String(req.params.id), req.user!.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = UpdateProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }
  const data = parsed.data;
  if (data.name !== undefined) project.name = data.name;
  if (data.description !== undefined) project.description = data.description;
  if (data.problemStatement !== undefined) project.problemStatement = data.problemStatement;
  if (data.type !== undefined) project.type = data.type;
  if (data.status !== undefined) {
    project.status = data.status;
    if (data.status === 'active') project.completedAt = null;
  }
  if (data.completionCriteria !== undefined) {
    project.completionCriteria = data.completionCriteria;
  }
  project.updatedAt = new Date().toISOString();
  persistDb();
  res.json({
    project: buildProjectSummary(project),
    completionCheck: computeCompletionCheck(project),
  });
});

projectRouter.delete('/:id', (req: AuthenticatedRequest, res) => {
  const ok = deleteOwnedProject(String(req.params.id), req.user!.id);
  if (!ok) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ deleted: true });
});

projectRouter.post('/:id/complete', (req: AuthenticatedRequest, res) => {
  const project = getOwnedProject(String(req.params.id), req.user!.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const reopen = Boolean(req.body?.reopen);
  if (reopen) {
    project.status = 'active';
    project.completedAt = null;
    project.updatedAt = new Date().toISOString();
    persistDb();
    res.json(buildWorkspaceData(project));
    return;
  }

  const check = computeCompletionCheck(project);
  if (!check.canComplete) {
    res.status(400).json({
      error: 'Project does not yet meet its defined completion requirements.',
      completionCheck: check,
    });
    return;
  }
  const now = new Date().toISOString();
  project.status = 'completed';
  project.completedAt = now;
  project.updatedAt = now;
  logProgress(
    req.user!.id,
    project.id,
    project.name,
    'project_completed',
    `Completed project "${project.name}" after satisfying all criteria.`,
  );
  persistDb();
  res.json(buildWorkspaceData(project));
});
