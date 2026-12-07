import { Router } from 'express';
import { z } from 'zod';
import { analyzePseudocode, executePseudocode, runTestSuite } from '../../src/interpreter/index.ts';
import type {
  ExecutionResultRecord,
  HintLevel,
  PseudocodeReview,
  TestCase,
} from '../../src/types/domain.ts';
import { AiServiceError } from '../ai/geminiClient.ts';
import { generatePseudocodeHint } from '../ai/hintService.ts';
import { runPseudocodeReview } from '../ai/pseudocodeReviewService.ts';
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

export const pseudocodeRouter = Router();
pseudocodeRouter.use(requireAuth);

const StepMappingSchema = z.object({
  stepId: z.string().min(1).max(64),
  startLine: z.number().int().min(1).max(10000),
  endLine: z.number().int().min(1).max(10000),
  note: z.string().max(240).default(''),
});

const SaveCodeSchema = z.object({
  content: z.string().max(60000),
  stepMappings: z.array(StepMappingSchema).max(100).optional(),
  createSnapshot: z.boolean().optional(),
  snapshotLabel: z.string().trim().max(80).optional(),
});

const ExecuteSchema = z.object({
  code: z.string().max(60000).optional(),
  inputs: z.array(z.string().max(500)).max(500).default([]),
});

const TestCaseSchema = z.object({
  name: z.string().trim().min(1, 'Test name is required.').max(100),
  description: z.string().trim().max(300).default(''),
  inputs: z.array(z.string().max(500)).max(200).default([]),
  expectedOutput: z.string().max(8000),
});

const HintRequestSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});

pseudocodeRouter.put('/:id/pseudocode', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = SaveCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid pseudocode payload.' });
    return;
  }

  const db = getDb();
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const now = new Date().toISOString();

  doc.content = parsed.data.content;
  if (parsed.data.stepMappings !== undefined) {
    doc.stepMappings = parsed.data.stepMappings.map((m) => ({
      ...m,
      endLine: Math.max(m.startLine, m.endLine),
    }));
  }
  doc.updatedAt = now;
  project.updatedAt = now;

  if (parsed.data.createSnapshot) {
    const nextVer = doc.currentVersion + 1;
    doc.currentVersion = nextVer;
    doc.versions.unshift({
      version: nextVer,
      label: parsed.data.snapshotLabel || `Snapshot v${nextVer}`,
      content: doc.content,
      createdAt: now,
    });
    doc.versions = doc.versions.slice(0, 30);
    logProgress(ownerId, project.id, project.name, 'code_saved', `Saved pseudocode snapshot v${nextVer}.`);
  }

  persistDb();
  res.json({ pseudocodeDocument: doc });
});

pseudocodeRouter.post('/:id/pseudocode/versions/:version/restore', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const versionNum = Number(req.params.version);
  const db = getDb();
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const target = doc.versions.find((v) => v.version === versionNum);
  if (!target) {
    res.status(404).json({ error: 'Pseudocode snapshot not found.' });
    return;
  }
  const now = new Date().toISOString();
  const backupVer = doc.currentVersion + 1;
  doc.versions.unshift({
    version: backupVer,
    label: `Auto-backup before restoring v${versionNum}`,
    content: doc.content,
    createdAt: now,
  });
  doc.currentVersion = backupVer;
  doc.versions = doc.versions.slice(0, 30);
  doc.content = target.content;
  doc.updatedAt = now;
  project.updatedAt = now;
  logProgress(ownerId, project.id, project.name, 'code_saved', `Restored pseudocode v${versionNum}.`);
  persistDb();
  res.json(buildWorkspaceData(project));
});

/** Deterministic AST execution — zero LLM / eval(). */
pseudocodeRouter.post('/:id/pseudocode/execute', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = ExecuteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid execution request.' });
    return;
  }

  const db = getDb();
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const source = parsed.data.code !== undefined ? parsed.data.code : doc.content;

  // Keep saved draft current without overwriting version history
  if (parsed.data.code !== undefined && parsed.data.code !== doc.content) {
    doc.content = parsed.data.code;
    doc.updatedAt = new Date().toISOString();
  }

  const output = executePseudocode(source, parsed.data.inputs);
  const record: ExecutionResultRecord = {
    id: newId('exe'),
    projectId: project.id,
    ownerId,
    mode: 'manual',
    status: output.status,
    inputs: parsed.data.inputs,
    outputText: output.outputText,
    errors: output.errors,
    warnings: output.warnings,
    variables: output.variables,
    stepCount: output.stepCount,
    loopIterations: output.loopIterations,
    durationMs: output.durationMs,
    createdAt: new Date().toISOString(),
  };

  db.executionResults.unshift(record);
  const projectRuns = db.executionResults.filter((r) => r.projectId === project.id);
  if (projectRuns.length > 40) {
    const keep = new Set(projectRuns.slice(0, 40).map((r) => r.id));
    db.executionResults = db.executionResults.filter(
      (r) => r.projectId !== project.id || keep.has(r.id),
    );
  }

  logProgress(
    ownerId,
    project.id,
    project.name,
    'code_executed',
    `Executed pseudocode (${output.status.replace('_', ' ')} · ${output.stepCount} steps · ${output.durationMs}ms).`,
  );
  persistDb();
  res.json({ execution: output, record });
});

/** Test Cases CRUD */
pseudocodeRouter.post('/:id/tests', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = TestCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test case.' });
    return;
  }
  const db = getDb();
  const existingCount = db.testCases.filter((t) => t.projectId === project.id).length;
  if (existingCount >= 50) {
    res.status(400).json({ error: 'Maximum of 50 test cases per project reached.' });
    return;
  }
  const tc: TestCase = {
    id: newId('tst'),
    projectId: project.id,
    ownerId,
    name: parsed.data.name,
    description: parsed.data.description,
    inputs: parsed.data.inputs,
    expectedOutput: parsed.data.expectedOutput,
    lastStatus: 'untested',
    lastActualOutput: '',
    lastError: null,
    lastRunAt: null,
    createdAt: new Date().toISOString(),
  };
  db.testCases.push(tc);
  persistDb();
  res.status(201).json({ testCase: tc });
});

pseudocodeRouter.patch('/:id/tests/:testId', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const parsed = TestCaseSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test update.' });
    return;
  }
  const db = getDb();
  const tc = db.testCases.find((t) => t.id === String(req.params.testId) && t.projectId === project.id);
  if (!tc) {
    res.status(404).json({ error: 'Test case not found.' });
    return;
  }
  if (parsed.data.name !== undefined) tc.name = parsed.data.name;
  if (parsed.data.description !== undefined) tc.description = parsed.data.description;
  if (parsed.data.inputs !== undefined) tc.inputs = parsed.data.inputs;
  if (parsed.data.expectedOutput !== undefined) tc.expectedOutput = parsed.data.expectedOutput;
  tc.lastStatus = 'untested';
  tc.lastError = null;
  persistDb();
  res.json({ testCase: tc });
});

pseudocodeRouter.delete('/:id/tests/:testId', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const db = getDb();
  const idx = db.testCases.findIndex((t) => t.id === String(req.params.testId) && t.projectId === project.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Test case not found.' });
    return;
  }
  db.testCases.splice(idx, 1);
  persistDb();
  res.json({ deleted: true });
});

pseudocodeRouter.post('/:id/tests/run', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const db = getDb();
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const source = typeof req.body?.code === 'string' ? req.body.code.slice(0, 60000) : doc.content;
  const singleTestId = typeof req.body?.testId === 'string' ? req.body.testId : null;

  const allCases = db.testCases.filter((t) => t.projectId === project.id);
  const targets = singleTestId ? allCases.filter((t) => t.id === singleTestId) : allCases;
  if (targets.length === 0) {
    res.status(400).json({ error: 'Create at least one test case before running tests.' });
    return;
  }

  const suite = runTestSuite(
    source,
    targets.map((t) => ({ id: t.id, name: t.name, inputs: t.inputs, expectedOutput: t.expectedOutput })),
  );

  const now = new Date().toISOString();
  for (const r of suite.results) {
    const tc = allCases.find((t) => t.id === r.testId);
    if (tc) {
      tc.lastStatus = r.status;
      tc.lastActualOutput = r.actualOutput;
      tc.lastError = r.errorMessage ?? null;
      tc.lastRunAt = now;
    }
  }

  const record: ExecutionResultRecord = {
    id: newId('exe'),
    projectId: project.id,
    ownerId,
    mode: 'test_suite',
    status: suite.errors > 0 ? 'runtime_error' : 'success',
    inputs: [],
    outputText: `${suite.passed}/${suite.total} test cases passed`,
    errors: [],
    warnings: [],
    variables: {},
    stepCount: suite.results.reduce((acc, r) => acc + r.stepCount, 0),
    loopIterations: 0,
    durationMs: suite.durationMs,
    testSummary: {
      total: suite.total,
      passed: suite.passed,
      failed: suite.failed,
      errors: suite.errors,
    },
    createdAt: now,
  };
  db.executionResults.unshift(record);

  logProgress(
    ownerId,
    project.id,
    project.name,
    'tests_run',
    `Ran ${suite.total} test case${suite.total === 1 ? '' : 's'}: ${suite.passed} passed, ${suite.failed} failed, ${suite.errors} error.`,
  );
  persistDb();
  res.json({ suite, workspace: buildWorkspaceData(project) });
});

/** Dedicated Pseudocode AI Review + deterministic checks */
pseudocodeRouter.post('/:id/pseudocode/review', async (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const db = getDb();
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const source = typeof req.body?.code === 'string' ? req.body.code.slice(0, 60000) : doc.content;
  if (!source.trim()) {
    res.status(400).json({ error: 'Write some pseudocode before running Find Mistakes.' });
    return;
  }

  if (source !== doc.content) {
    doc.content = source;
    doc.updatedAt = new Date().toISOString();
  }

  const analysis = analyzePseudocode(source);
  const lastExecution =
    db.executionResults
      .filter((e) => e.projectId === project.id && e.mode === 'manual')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const testCases = db.testCases.filter((t) => t.projectId === project.id);
  const steps = db.logicSteps
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  const prevReviews = db.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion);
  const reviewVersion = (prevReviews[0]?.reviewVersion ?? 0) + 1;

  try {
    const result = await runPseudocodeReview({
      projectName: project.name,
      problemStatement: project.problemStatement,
      code: source,
      analysis,
      lastExecution,
      testCases,
      approvedSteps: steps,
    });

    const review: PseudocodeReview = {
      id: newId('prv'),
      projectId: project.id,
      ownerId,
      documentVersion: doc.currentVersion,
      reviewVersion,
      summary: result.summary,
      strengths: result.strengths,
      deterministicErrorCount: result.deterministicErrorCount,
      aiIssueCount: result.aiIssueCount,
      issues: result.issues,
      createdAt: new Date().toISOString(),
    };
    db.pseudocodeReviews.unshift(review);

    logProgress(
      ownerId,
      project.id,
      project.name,
      'code_reviewed',
      `Pseudocode Review v${reviewVersion} found ${result.issues.length} issue${result.issues.length === 1 ? '' : 's'}.`,
    );
    persistDb();
    res.json({ review, workspace: buildWorkspaceData(project) });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Pseudocode review failed.' });
  }
});

pseudocodeRouter.post('/:id/pseudocode/issues/:issueId/hint', async (req: AuthenticatedRequest, res) => {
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
  const doc = db.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const issue = db.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .flatMap((r) => r.issues)
    .find((i) => i.id === issueId);

  if (!issue) {
    res.status(404).json({ error: 'Pseudocode issue not found.' });
    return;
  }

  const existing = db.hintHistory.find(
    (h) => h.projectId === project.id && h.scope === 'pseudocode' && h.issueId === issueId && h.level === level,
  );
  if (existing) {
    res.json({ hint: existing, cached: true });
    return;
  }

  const previousHints = db.hintHistory
    .filter(
      (h) => h.projectId === project.id && h.scope === 'pseudocode' && h.issueId === issueId && h.level < level,
    )
    .sort((a, b) => a.level - b.level);

  if (level > 1 && previousHints.length < level - 1) {
    res.status(400).json({ error: `Unlock Level ${level - 1} hint first before requesting Level ${level}.` });
    return;
  }

  try {
    const generated = await generatePseudocodeHint({
      problemStatement: project.problemStatement,
      code: doc.content,
      issue,
      level,
      previousHints,
    });
    const entry = {
      id: newId('hnt'),
      projectId: project.id,
      ownerId,
      scope: 'pseudocode' as const,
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
      `Unlocked Pseudocode Hint Level ${level} for "${issue.category}".`,
    );
    persistDb();
    res.json({ hint: entry, cached: false });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err instanceof Error ? err.message : 'Could not generate hint.' });
  }
});

pseudocodeRouter.patch('/:id/pseudocode/issues/:issueId/resolve', (req: AuthenticatedRequest, res) => {
  const ownerId = req.user!.id;
  const project = getOwnedProject(String(req.params.id), ownerId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const issueId = String(req.params.issueId);
  const resolved = Boolean(req.body?.resolved);

  const db = getDb();
  const issue = db.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .flatMap((r) => r.issues)
    .find((i) => i.id === issueId);
  if (!issue) {
    res.status(404).json({ error: 'Pseudocode issue not found.' });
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
      `Marked pseudocode issue "${issue.category}" resolved.`,
    );
  }
  persistDb();
  res.json(buildWorkspaceData(project));
});
