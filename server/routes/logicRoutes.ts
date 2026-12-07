import { Router } from 'express';
import { z } from 'zod';
import type { HintLevel, LogicReview, LogicStep } from '../../src/types/domain.ts';
import { AiServiceError } from '../ai/geminiClient.ts';
import { generateLogicHint } from '../ai/hintService.ts';
import { runLogicReview } from '../ai/logicReviewService.ts';
import { requireAuth } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import {
  buildWorkspaceData,
  getDb,
  getOwnedProject,
  logProgress,
  newId,
  persistDb,
} from '../store.ts';

export const logicRouter = Router();
logicRouter.use(requireAuth);

const StepInputSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().max(160),
  stepType: z.enum([
    'input',
    'processing',
    'decision',
    'loop',
    'output',
    'validation',
    'storage',
    'custom',
  ]),
  explanation: z.string().max(1500).default(''),
  condition: z.string().max(400).default(''),
  inputReq: z.string().max(300).default(''),
  expectedOutput: z.string().max(400).default(''),
  dependencies: z.array(z.string().max(64)).max(30).default([]),
  linkedNote: z.string().max(1000).default(''),
  completed: z.boolean().default(false),
});

const SaveLogicSchema = z.object({
  freeFormText: z.string().max(12000).default(''),
  problemStatement: z.string().max(4000).optional(),
  steps: z.array(StepInputSchema).max(80),
  createSnapshot: z.boolean().optional(),
  snapshotLabel: z.string().trim().max(80).optional(),
});

const ApprovalSchema = z.object({
  decision: z.enum(['approve', 'reject', 'reset_draft']),
  note: z.string().trim().max(600).default(''),
});

const HintRequestSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});

logicRouter.put('/:id/logic', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = SaveLogicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid logic plan payload.' });
    return;
  }

  const db = getDb();
  const plan = db.logicPlans.find((p) => p.projectId === project.id)!;
  const now = new Date().toISOString();

  if (parsed.data.problemStatement !== undefined) {
    project.problemStatement = parsed.data.problemStatement.trim();
  }

  const validStepIds = new Set(parsed.data.steps.map((s) => s.id));
  const normalizedSteps: LogicStep[] = parsed.data.steps.map((s, idx) => ({
    id: s.id,
    projectId: project.id,
    planId: plan.id,
    ownerId,
    order: idx + 1,
    title: s.title || `Step ${idx + 1}`,
    stepType: s.stepType,
    explanation: s.explanation,
    condition: s.condition,
    inputReq: s.inputReq,
    expectedOutput: s.expectedOutput,
    dependencies: s.dependencies.filter((dep) => dep !== s.id && validStepIds.has(dep)),
    linkedNote: s.linkedNote,
    completed: s.completed,
  }));

  db.logicSteps = db.logicSteps.filter((s) => s.projectId !== project.id);
  db.logicSteps.push(...normalizedSteps);
  plan.freeFormText = parsed.data.freeFormText;
  plan.updatedAt = now;
  project.updatedAt = now;

  // Snapshot preservation when requested explicitly
  if (parsed.data.createSnapshot) {
    const nextVersion = plan.currentVersion + 1;
    plan.currentVersion = nextVersion;
    plan.versions.unshift({
      version: nextVersion,
      label: parsed.data.snapshotLabel || `Revision v${nextVersion}`,
      createdAt: now,
      freeFormText: plan.freeFormText,
      steps: normalizedSteps.map(({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest),
    });
    plan.versions = plan.versions.slice(0, 25);
    logProgress(ownerId, project.id, project.name, 'logic_saved', `Saved logic snapshot v${nextVersion}.`);
  }

  persistDb();
  res.json(buildWorkspaceData(project));
});

logicRouter.post('/:id/logic/versions/:version/restore', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const versionNum = Number(req.params.version);
  const db = getDb();
  const plan = db.logicPlans.find((p) => p.projectId === project.id)!;
  const target = plan.versions.find((v) => v.version === versionNum);
  if (!target) {
    res.status(404).json({ error: 'Logic version snapshot not found.' });
    return;
  }

  const now = new Date().toISOString();
  const currentSteps = db.logicSteps
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  // Preserve current state before restoring so original work is never lost
  const backupVer = plan.currentVersion + 1;
  plan.versions.unshift({
    version: backupVer,
    label: `Auto-backup before restoring v${versionNum}`,
    createdAt: now,
    freeFormText: plan.freeFormText,
    steps: currentSteps.map(({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest),
  });
  plan.currentVersion = backupVer;
  plan.versions = plan.versions.slice(0, 25);

  plan.freeFormText = target.freeFormText;
  plan.updatedAt = now;
  db.logicSteps = db.logicSteps.filter((s) => s.projectId !== project.id);
  db.logicSteps.push(
    ...target.steps.map((s, idx) => ({
      ...s,
      order: idx + 1,
      projectId: project.id,
      planId: plan.id,
      ownerId,
    })),
  );
  project.updatedAt = now;
  logProgress(ownerId, project.id, project.name, 'logic_saved', `Restored logic plan v${versionNum}.`);
  persistDb();
  res.json(buildWorkspaceData(project));
});

logicRouter.post('/:id/logic/review', async (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const db = getDb();
  const plan = db.logicPlans.find((p) => p.projectId === project.id)!;
  const steps = db.logicSteps
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  if (steps.length === 0 && !plan.freeFormText.trim()) {
    res.status(400).json({ error: 'Add at least one logic step or free-form explanation before reviewing.' });
    return;
  }

  const prevStatus = plan.status;
  plan.status = 'reviewing';
  persistDb();

  const existingReviews = db.logicReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion);
  const previousReview = existingReviews[0] ?? null;

  try {
    const result = await runLogicReview({
      projectName: project.name,
      problemStatement: project.problemStatement,
      description: project.description,
      steps,
      freeFormText: plan.freeFormText,
      previousReview,
    });

    const now = new Date().toISOString();
    const reviewVersion = (previousReview?.reviewVersion ?? 0) + 1;
    const review: LogicReview = {
      id: newId('lrv'),
      projectId: project.id,
      ownerId,
      planVersion: plan.currentVersion,
      reviewVersion,
      summary: result.summary,
      aiRecommendation: result.aiRecommendation,
      strengths: result.strengths,
      checks: result.checks,
      issues: result.issues,
      resolvedFromPrevious: result.resolvedFromPrevious,
      remainingFromPrevious: result.remainingFromPrevious,
      createdAt: now,
    };

    db.logicReviews.unshift(review);
    plan.aiRecommendation = result.aiRecommendation;
    // AI NEVER automatically sets status to 'approved_by_user'
    plan.status =
      result.aiRecommendation === 'ready_for_user_approval'
        ? 'ready_for_user_approval'
        : 'needs_improvement';
    plan.updatedAt = now;
    project.updatedAt = now;

    logProgress(
      ownerId,
      project.id,
      project.name,
      'logic_reviewed',
      `Logic Review v${reviewVersion} completed (${result.issues.length} issue${result.issues.length === 1 ? '' : 's'} found).`,
    );
    persistDb();
    res.json({ review, workspace: buildWorkspaceData(project) });
  } catch (err) {
    plan.status = prevStatus;
    persistDb();
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Logic review failed.' });
  }
});

logicRouter.post('/:id/logic/issues/:issueId/hint', async (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = HintRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Hint level must be 1, 2, 3, or 4.' });
    return;
  }
  const level: HintLevel = parsed.data.level;
  const issueId = String(req.params.issueId);

  const db = getDb();
  const plan = db.logicPlans.find((p) => p.projectId === project.id)!;
  const steps = db.logicSteps
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  const issue = db.logicReviews
    .filter((r) => r.projectId === project.id)
    .flatMap((r) => r.issues)
    .find((i) => i.id === issueId);
  if (!issue) {
    res.status(404).json({ error: 'Logic issue not found.' });
    return;
  }

  // Return cached hint if already unlocked for this exact issue & level
  const existing = db.hintHistory.find(
    (h) => h.projectId === project.id && h.scope === 'logic' && h.issueId === issueId && h.level === level,
  );
  if (existing) {
    res.json({ hint: existing, cached: true });
    return;
  }

  // Enforce progressive unlocking (must view prior level first when level > 1)
  const previousHints = db.hintHistory
    .filter((h) => h.projectId === project.id && h.scope === 'logic' && h.issueId === issueId && h.level < level)
    .sort((a, b) => a.level - b.level);

  if (level > 1 && previousHints.length < level - 1) {
    res.status(400).json({ error: `Unlock Level ${level - 1} logic hint first before requesting Level ${level}.` });
    return;
  }

  try {
    const generated = await generateLogicHint({
      problemStatement: project.problemStatement,
      steps,
      freeFormText: plan.freeFormText,
      issue,
      level,
      previousHints,
    });

    const entry = {
      id: newId('hnt'),
      projectId: project.id,
      ownerId,
      scope: 'logic' as const,
      issueId,
      level,
      levelLabel: generated.levelLabel,
      title: generated.title,
      content: generated.content,
      guidingQuestion: generated.guidingQuestion,
      createdAt: new Date().toISOString(),
    };
    db.hintHistory.push(entry);
    logProgress(
      ownerId,
      project.id,
      project.name,
      'hint_viewed',
      `Unlocked Logic Hint Level ${level} for "${issue.category}".`,
    );
    persistDb();
    res.json({ hint: entry, cached: false });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not generate logic hint.' });
  }
});

logicRouter.patch('/:id/logic/issues/:issueId/resolve', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const issueId = String(req.params.issueId);
  const resolved = Boolean(req.body?.resolved);

  const db = getDb();
  const issue = db.logicReviews
    .filter((r) => r.projectId === project.id)
    .flatMap((r) => r.issues)
    .find((i) => i.id === issueId);
  if (!issue) {
    res.status(404).json({ error: 'Logic issue not found.' });
    return;
  }
  issue.resolved = resolved;
  issue.resolvedAt = resolved ? new Date().toISOString() : null;
  if (resolved) {
    logProgress(
      ownerId,
      project.id,
      project.name,
      'issue_resolved',
      `Marked logic issue "${issue.category}" resolved.`,
    );
  }
  persistDb();
  res.json(buildWorkspaceData(project));
});

/** Separate manual user approval workflow (distinct from AI readiness recommendation). */
logicRouter.post('/:id/logic/approval', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = ApprovalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid approval decision.' });
    return;
  }
  const db = getDb();
  const plan = db.logicPlans.find((p) => p.projectId === project.id)!;
  const steps = db.logicSteps.filter((s) => s.projectId === project.id);
  const now = new Date().toISOString();

  if (parsed.data.decision === 'approve') {
    if (steps.length === 0) {
      res.status(400).json({ error: 'Add at least one structured step before approving your logic plan.' });
      return;
    }
    plan.status = 'approved_by_user';
    plan.userApprovedAt = now;
    plan.userApprovalNote = parsed.data.note;
    logProgress(ownerId, project.id, project.name, 'logic_approved', 'Manually approved logic plan.');
  } else if (parsed.data.decision === 'reject') {
    plan.status = 'revisions_required';
    plan.userApprovedAt = null;
    plan.userApprovalNote = parsed.data.note;
    logProgress(
      ownerId,
      project.id,
      project.name,
      'logic_rejected',
      'Marked logic plan as revisions required.',
    );
  } else {
    plan.status = 'draft';
    plan.userApprovedAt = null;
    plan.userApprovalNote = '';
  }

  plan.updatedAt = now;
  project.updatedAt = now;
  persistDb();
  res.json(buildWorkspaceData(project));
});
