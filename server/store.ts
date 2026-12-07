import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ExecutionResultRecord,
  HintHistoryEntry,
  HintLevel,
  LearningAnalytics,
  LogicPlan,
  LogicReview,
  LogicStep,
  ProgressEvent,
  ProgressEventType,
  Project,
  ProjectSummary,
  ProjectType,
  ProjectWorkspaceData,
  PseudocodeDocument,
  PseudocodeReview,
  TestCase,
  User,
  UserPreferences,
} from '../src/types/domain.ts';
import { DATA_DIR, DB_FILE_PATH } from './config.ts';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface DatabaseState {
  users: StoredUser[];
  projects: Project[];
  logicPlans: LogicPlan[];
  logicSteps: LogicStep[];
  logicReviews: LogicReview[];
  pseudocodeDocuments: PseudocodeDocument[];
  testCases: TestCase[];
  executionResults: ExecutionResultRecord[];
  pseudocodeReviews: PseudocodeReview[];
  hintHistory: HintHistoryEntry[];
  progressHistory: ProgressEvent[];
}

function emptyState(): DatabaseState {
  return {
    users: [],
    projects: [],
    logicPlans: [],
    logicSteps: [],
    logicReviews: [],
    pseudocodeDocuments: [],
    testCases: [],
    executionResults: [],
    pseudocodeReviews: [],
    hintHistory: [],
    progressHistory: [],
  };
}

let state: DatabaseState = loadFromDisk();

function loadFromDisk(): DatabaseState {
  try {
    if (!fs.existsSync(DB_FILE_PATH)) {
      return emptyState();
    }
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      logicPlans: Array.isArray(parsed.logicPlans) ? parsed.logicPlans : [],
      logicSteps: Array.isArray(parsed.logicSteps) ? parsed.logicSteps : [],
      logicReviews: Array.isArray(parsed.logicReviews) ? parsed.logicReviews : [],
      pseudocodeDocuments: Array.isArray(parsed.pseudocodeDocuments) ? parsed.pseudocodeDocuments : [],
      testCases: Array.isArray(parsed.testCases) ? parsed.testCases : [],
      executionResults: Array.isArray(parsed.executionResults) ? parsed.executionResults : [],
      pseudocodeReviews: Array.isArray(parsed.pseudocodeReviews) ? parsed.pseudocodeReviews : [],
      hintHistory: Array.isArray(parsed.hintHistory) ? parsed.hintHistory : [],
      progressHistory: Array.isArray(parsed.progressHistory) ? parsed.progressHistory : [],
    };
  } catch {
    return emptyState();
  }
}

export function persistDb(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = path.resolve(DATA_DIR, `logiclab-db.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE_PATH);
}

export function getDb(): DatabaseState {
  return state;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function stripPassword(u: StoredUser): User {
  const { passwordHash: _ignored, ...safe } = u;
  return safe;
}

export function defaultPreferences(): UserPreferences {
  return {
    theme: 'dark',
    editorFontSize: 14,
    autosaveEnabled: true,
    wordWrap: false,
  };
}

export function findUserById(id: string): User | null {
  const found = state.users.find((u) => u.id === id);
  return found ? stripPassword(found) : null;
}

export function findStoredUserByEmail(email: string): StoredUser | null {
  const norm = email.trim().toLowerCase();
  return state.users.find((u) => u.email.toLowerCase() === norm) ?? null;
}

export function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  isGuest: boolean;
}): User {
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: newId('usr'),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    isGuest: input.isGuest,
    preferences: defaultPreferences(),
    createdAt: now,
  };
  state.users.push(user);
  seedStarterProjects(user.id);
  persistDb();
  return stripPassword(user);
}

export function updateUserPreferences(
  userId: string,
  patch: Partial<UserPreferences> & { name?: string },
): User | null {
  const found = state.users.find((u) => u.id === userId);
  if (!found) return null;
  if (patch.name !== undefined) found.name = patch.name.trim();
  if (patch.theme !== undefined) found.preferences.theme = patch.theme;
  if (patch.editorFontSize !== undefined) found.preferences.editorFontSize = patch.editorFontSize;
  if (patch.autosaveEnabled !== undefined) found.preferences.autosaveEnabled = patch.autosaveEnabled;
  if (patch.wordWrap !== undefined) found.preferences.wordWrap = patch.wordWrap;
  persistDb();
  return stripPassword(found);
}

export function logProgress(
  ownerId: string,
  projectId: string,
  projectName: string,
  type: ProgressEventType,
  detail: string,
): void {
  state.progressHistory.unshift({
    id: newId('evt'),
    ownerId,
    projectId,
    projectName,
    type,
    detail,
    createdAt: new Date().toISOString(),
  });
  // Keep user history bounded to last 500 events
  const userEvents = state.progressHistory.filter((e) => e.ownerId === ownerId);
  if (userEvents.length > 500) {
    const keepIds = new Set(userEvents.slice(0, 500).map((e) => e.id));
    state.progressHistory = state.progressHistory.filter(
      (e) => e.ownerId !== ownerId || keepIds.has(e.id),
    );
  }
}

export function createProjectRecord(input: {
  ownerId: string;
  name: string;
  description: string;
  problemStatement: string;
  type: ProjectType;
}): Project {
  const now = new Date().toISOString();
  const project: Project = {
    id: newId('prj'),
    ownerId: input.ownerId,
    name: input.name.trim(),
    description: input.description.trim(),
    problemStatement: input.problemStatement.trim(),
    type: input.type,
    status: 'active',
    completionCriteria: {
      requireApprovedLogic: true,
      requirePassingTests: true,
      requireNoOpenCriticalIssues: true,
    },
    completedAt: null,
    lastOpenedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  state.projects.push(project);

  const plan: LogicPlan = {
    id: newId('pln'),
    projectId: project.id,
    ownerId: input.ownerId,
    freeFormText: '',
    currentVersion: 1,
    versions: [],
    status: 'draft',
    aiRecommendation: 'not_reviewed',
    userApprovedAt: null,
    userApprovalNote: '',
    updatedAt: now,
  };
  state.logicPlans.push(plan);

  const starterCode = `// ${project.name}\n// Write your pseudocode based on your logic plan.\n\nINPUT value\nOUTPUT value\n`;
  const doc: PseudocodeDocument = {
    id: newId('doc'),
    projectId: project.id,
    ownerId: input.ownerId,
    content: starterCode,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        label: 'Initial draft',
        content: starterCode,
        createdAt: now,
      },
    ],
    stepMappings: [],
    updatedAt: now,
  };
  state.pseudocodeDocuments.push(doc);

  logProgress(input.ownerId, project.id, project.name, 'project_created', `Created project "${project.name}".`);
  persistDb();
  return project;
}

export function getOwnedProject(projectId: string, ownerId: string): Project | null {
  return state.projects.find((p) => p.id === projectId && p.ownerId === ownerId) ?? null;
}

export function deleteOwnedProject(projectId: string, ownerId: string): boolean {
  const idx = state.projects.findIndex((p) => p.id === projectId && p.ownerId === ownerId);
  if (idx === -1) return false;
  state.projects.splice(idx, 1);
  state.logicPlans = state.logicPlans.filter((x) => x.projectId !== projectId);
  state.logicSteps = state.logicSteps.filter((x) => x.projectId !== projectId);
  state.logicReviews = state.logicReviews.filter((x) => x.projectId !== projectId);
  state.pseudocodeDocuments = state.pseudocodeDocuments.filter((x) => x.projectId !== projectId);
  state.testCases = state.testCases.filter((x) => x.projectId !== projectId);
  state.executionResults = state.executionResults.filter((x) => x.projectId !== projectId);
  state.pseudocodeReviews = state.pseudocodeReviews.filter((x) => x.projectId !== projectId);
  state.hintHistory = state.hintHistory.filter((x) => x.projectId !== projectId);
  state.progressHistory = state.progressHistory.filter((x) => x.projectId !== projectId);
  persistDb();
  return true;
}

export function computeCompletionCheck(project: Project) {
  const plan = state.logicPlans.find((p) => p.projectId === project.id);
  const tests = state.testCases.filter((t) => t.projectId === project.id);
  const latestLogicRev = state.logicReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion)[0];
  const latestCodeRev = state.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion)[0];

  const logicApproved = plan?.status === 'approved_by_user';
  const testsPassing = tests.length > 0 && tests.every((t) => t.lastStatus === 'passed');
  const openCriticalLogic =
    latestLogicRev?.issues.filter((i) => !i.resolved && i.severity === 'critical').length ?? 0;
  const openCriticalCode =
    latestCodeRev?.issues.filter((i) => !i.resolved && i.severity === 'critical').length ?? 0;
  const noOpenCriticalIssues = openCriticalLogic === 0 && openCriticalCode === 0;

  const canComplete =
    (!project.completionCriteria.requireApprovedLogic || logicApproved) &&
    (!project.completionCriteria.requirePassingTests || testsPassing) &&
    (!project.completionCriteria.requireNoOpenCriticalIssues || noOpenCriticalIssues);

  return { logicApproved, testsPassing, noOpenCriticalIssues, canComplete };
}

export function buildProjectSummary(project: Project): ProjectSummary {
  const plan = state.logicPlans.find((p) => p.projectId === project.id);
  const steps = state.logicSteps.filter((s) => s.projectId === project.id);
  const tests = state.testCases.filter((t) => t.projectId === project.id);
  const latestLogicRev = state.logicReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion)[0];
  const latestCodeRev = state.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion)[0];
  const lastExec = state.executionResults
    .filter((e) => e.projectId === project.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const completedStepCount = steps.filter((s) => s.completed).length;
  const testsPassedCount = tests.filter((t) => t.lastStatus === 'passed').length;
  const openLogicIssues = latestLogicRev?.issues.filter((i) => !i.resolved).length ?? 0;
  const openCodeIssues = latestCodeRev?.issues.filter((i) => !i.resolved).length ?? 0;

  // Deterministic milestone progress (0..100%)
  let pct = 0;
  if (steps.length > 0) pct += 20;
  if (latestLogicRev) pct += 15;
  if (plan?.status === 'approved_by_user') pct += 20;
  if (lastExec && lastExec.status === 'success') pct += 20;
  if (tests.length > 0) {
    pct += Math.round((testsPassedCount / tests.length) * 20);
  }
  if (project.status === 'completed') pct = 100;
  else if (openLogicIssues === 0 && openCodeIssues === 0 && pct >= 95) pct = 95;

  return {
    ...project,
    stepCount: steps.length,
    completedStepCount,
    logicStatus: plan?.status ?? 'draft',
    aiRecommendation: plan?.aiRecommendation ?? 'not_reviewed',
    testCount: tests.length,
    testsPassedCount,
    openLogicIssues,
    openCodeIssues,
    progressPercent: Math.min(100, pct),
    lastExecutionStatus: lastExec?.status ?? null,
  };
}

export function buildWorkspaceData(project: Project): ProjectWorkspaceData {
  const logicPlan = state.logicPlans.find((p) => p.projectId === project.id)!;
  const logicSteps = state.logicSteps
    .filter((s) => s.projectId === project.id)
    .sort((a, b) => a.order - b.order);
  const logicReviews = state.logicReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion);
  const pseudocodeDocument = state.pseudocodeDocuments.find((d) => d.projectId === project.id)!;
  const testCases = state.testCases
    .filter((t) => t.projectId === project.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const executionResults = state.executionResults
    .filter((e) => e.projectId === project.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);
  const pseudocodeReviews = state.pseudocodeReviews
    .filter((r) => r.projectId === project.id)
    .sort((a, b) => b.reviewVersion - a.reviewVersion);
  const hintHistory = state.hintHistory
    .filter((h) => h.projectId === project.id)
    .sort((a, b) => a.level - b.level || a.createdAt.localeCompare(b.createdAt));

  return {
    project,
    logicPlan,
    logicSteps,
    logicReviews,
    pseudocodeDocument,
    testCases,
    executionResults,
    pseudocodeReviews,
    hintHistory,
    completionCheck: computeCompletionCheck(project),
  };
}

export function buildLearningAnalytics(ownerId: string): LearningAnalytics {
  const projects = state.projects.filter((p) => p.ownerId === ownerId);
  const summaries = projects.map(buildProjectSummary);
  const logicPlans = state.logicPlans.filter((p) => p.ownerId === ownerId);
  const logicReviews = state.logicReviews.filter((r) => r.ownerId === ownerId);
  const codeReviews = state.pseudocodeReviews.filter((r) => r.ownerId === ownerId);
  const executions = state.executionResults.filter((e) => e.ownerId === ownerId);
  const tests = state.testCases.filter((t) => t.ownerId === ownerId);
  const hints = state.hintHistory.filter((h) => h.ownerId === ownerId);
  const events = state.progressHistory.filter((e) => e.ownerId === ownerId);

  const pendingReviews = summaries.filter(
    (s) =>
      s.status === 'active' &&
      (s.logicStatus === 'draft' ||
        s.logicStatus === 'needs_improvement' ||
        s.logicStatus === 'ready_for_user_approval' ||
        s.logicStatus === 'revisions_required'),
  ).length;

  const categoryMap = new Map<string, { count: number; resolved: number }>();
  let issuesDetected = 0;
  let issuesResolved = 0;

  for (const rev of logicReviews) {
    for (const issue of rev.issues) {
      issuesDetected += 1;
      if (issue.resolved) issuesResolved += 1;
      const entry = categoryMap.get(issue.category) ?? { count: 0, resolved: 0 };
      entry.count += 1;
      if (issue.resolved) entry.resolved += 1;
      categoryMap.set(issue.category, entry);
    }
  }
  for (const rev of codeReviews) {
    for (const issue of rev.issues) {
      issuesDetected += 1;
      if (issue.resolved) issuesResolved += 1;
      const entry = categoryMap.get(issue.category) ?? { count: 0, resolved: 0 };
      entry.count += 1;
      if (issue.resolved) entry.resolved += 1;
      categoryMap.set(issue.category, entry);
    }
  }

  const levelLabels: Record<HintLevel, string> = {
    1: 'Level 1 · Subtle',
    2: 'Level 2 · Specific',
    3: 'Level 3 · Conceptual',
    4: 'Level 4 · Guided',
  };
  const hintsByLevel = ([1, 2, 3, 4] as HintLevel[]).map((level) => ({
    level,
    label: levelLabels[level],
    logicCount: hints.filter((h) => h.scope === 'logic' && h.level === level).length,
    codeCount: hints.filter((h) => h.scope === 'pseudocode' && h.level === level).length,
  }));

  // Build last 7 days activity series
  const dailyActivity: Array<{ date: string; label: string; count: number }> = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    const count = events.filter((e) => e.createdAt.slice(0, 10) === key).length;
    dailyActivity.push({ date: key, label, count });
  }

  const issuesByCategory = Array.from(categoryMap.entries())
    .map(([category, vals]) => ({ category, ...vals }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const recentProjects = [...summaries]
    .filter((s) => s.status !== 'archived')
    .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt))
    .slice(0, 6);

  return {
    totals: {
      projectsTotal: projects.length,
      projectsActive: projects.filter((p) => p.status === 'active').length,
      projectsCompleted: projects.filter((p) => p.status === 'completed').length,
      projectsArchived: projects.filter((p) => p.status === 'archived').length,
      pendingReviews,
      plansReviewed: logicReviews.length,
      plansApproved: logicPlans.filter((p) => p.status === 'approved_by_user').length,
      programsExecuted: executions.length,
      testsTotal: tests.length,
      testsPassed: tests.filter((t) => t.lastStatus === 'passed').length,
      issuesDetected,
      issuesResolved,
      hintsViewed: hints.length,
    },
    hintsByLevel,
    issuesByCategory,
    dailyActivity,
    recentEvents: events.slice(0, 15),
    recentProjects,
  };
}

/**
 * Seeds two realistic starter learning projects for a brand-new user account
 * so every workspace view can be exercised immediately.
 */
function seedStarterProjects(ownerId: string): void {
  const now = new Date();
  const earlier = new Date(now.getTime() - 1000 * 60 * 90).toISOString();
  const nowIso = now.toISOString();

  // Starter Project 1: Prime Number Checker (approved logic plan + executable code + test cases)
  const p1Id = newId('prj');
  const plan1Id = newId('pln');
  const p1: Project = {
    id: p1Id,
    ownerId,
    name: 'Prime Number Verifier',
    description: 'Determine whether an input integer N is prime using trial division up to the square root.',
    problemStatement:
      'Given a single integer N, output "PRIME" if N is greater than 1 and has no positive divisors other than 1 and itself. Otherwise output "NOT PRIME". Handle edge cases such as N <= 1, N = 2, and even numbers.',
    type: 'math_logic',
    status: 'active',
    completionCriteria: {
      requireApprovedLogic: true,
      requirePassingTests: true,
      requireNoOpenCriticalIssues: true,
    },
    completedAt: null,
    lastOpenedAt: nowIso,
    createdAt: earlier,
    updatedAt: nowIso,
  };
  state.projects.push(p1);

  const s1Id = newId('stp');
  const s2Id = newId('stp');
  const s3Id = newId('stp');
  const s4Id = newId('stp');
  const s5Id = newId('stp');

  const p1Steps: LogicStep[] = [
    {
      id: s1Id,
      projectId: p1Id,
      planId: plan1Id,
      ownerId,
      order: 1,
      title: 'Read target integer N',
      stepType: 'input',
      explanation: 'Accept one integer value N from standard input.',
      condition: '',
      inputReq: 'Integer N',
      expectedOutput: 'Variable n initialized',
      dependencies: [],
      linkedNote: 'Ensure negative numbers and zero are still read cleanly before checking.',
      completed: true,
    },
    {
      id: s2Id,
      projectId: p1Id,
      planId: plan1Id,
      ownerId,
      order: 2,
      title: 'Reject numbers less than 2',
      stepType: 'validation',
      explanation: 'By definition, 0, 1, and negative integers are not prime numbers.',
      condition: 'n <= 1',
      inputReq: 'n',
      expectedOutput: 'Output "NOT PRIME" and stop early',
      dependencies: [s1Id],
      linkedNote: 'Common edge case caught before entering the divisor loop.',
      completed: true,
    },
    {
      id: s3Id,
      projectId: p1Id,
      planId: plan1Id,
      ownerId,
      order: 3,
      title: 'Initialize primality flag and bound',
      stepType: 'storage',
      explanation: 'Assume n is prime initially and compute the integer floor of sqrt(n).',
      condition: '',
      inputReq: 'n >= 2',
      expectedOutput: 'isPrime = TRUE, limit = FLOOR(SQRT(n))',
      dependencies: [s2Id],
      linkedNote: 'If n has a factor larger than sqrt(n), the paired factor must be <= sqrt(n).',
      completed: true,
    },
    {
      id: s4Id,
      projectId: p1Id,
      planId: plan1Id,
      ownerId,
      order: 4,
      title: 'Test candidate divisors from 2 to limit',
      stepType: 'loop',
      explanation: 'Check whether n MOD d equals 0 for each integer d from 2 through limit. Exit loop on first divisor found.',
      condition: 'd <= limit AND isPrime = TRUE',
      inputReq: 'n, limit',
      expectedOutput: 'isPrime updated to FALSE if any divisor divides n evenly',
      dependencies: [s3Id],
      linkedNote: 'Using BREAK avoids redundant iterations once a factor is discovered.',
      completed: true,
    },
    {
      id: s5Id,
      projectId: p1Id,
      planId: plan1Id,
      ownerId,
      order: 5,
      title: 'Print final classification',
      stepType: 'output',
      explanation: 'Output "PRIME" when isPrime remains TRUE; otherwise output "NOT PRIME".',
      condition: 'isPrime = TRUE',
      inputReq: 'isPrime',
      expectedOutput: '"PRIME" or "NOT PRIME"',
      dependencies: [s4Id],
      linkedNote: '',
      completed: true,
    },
  ];
  state.logicSteps.push(...p1Steps);

  const plan1: LogicPlan = {
    id: plan1Id,
    projectId: p1Id,
    ownerId,
    freeFormText:
      'Instead of testing every divisor up to N - 1 (O(N)), we only check integers from 2 up to FLOOR(SQRT(N)). For N = 2 or N = 3, the loop bound is 1, so the loop executes zero times and correctly leaves isPrime as TRUE.',
    currentVersion: 1,
    versions: [
      {
        version: 1,
        label: 'Approved trial-division plan',
        createdAt: earlier,
        freeFormText:
          'Instead of testing every divisor up to N - 1 (O(N)), we only check integers from 2 up to FLOOR(SQRT(N)). For N = 2 or N = 3, the loop bound is 1, so the loop executes zero times and correctly leaves isPrime as TRUE.',
        steps: p1Steps.map(({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest),
      },
    ],
    status: 'approved_by_user',
    aiRecommendation: 'ready_for_user_approval',
    userApprovedAt: earlier,
    userApprovalNote: 'Verified base cases (n <= 1, n = 2, n = 4) and sqrt termination bound.',
    updatedAt: earlier,
  };
  state.logicPlans.push(plan1);

  const p1Code = `// Prime Number Verifier — Trial division up to sqrt(n)
INPUT n

IF n <= 1 THEN
  OUTPUT "NOT PRIME"
ELSE
  SET isPrime = TRUE
  SET limit = FLOOR(SQRT(n))
  FOR d = 2 TO limit
    IF n MOD d = 0 THEN
      SET isPrime = FALSE
      BREAK
    END IF
  END FOR

  IF isPrime THEN
    OUTPUT "PRIME"
  ELSE
    OUTPUT "NOT PRIME"
  END IF
END IF`;

  state.pseudocodeDocuments.push({
    id: newId('doc'),
    projectId: p1Id,
    ownerId,
    content: p1Code,
    currentVersion: 1,
    versions: [{ version: 1, label: 'Initial implementation', content: p1Code, createdAt: earlier }],
    stepMappings: [
      { stepId: s1Id, startLine: 2, endLine: 2, note: 'Reads N from stdin' },
      { stepId: s2Id, startLine: 4, endLine: 5, note: 'Handles N <= 1 edge case' },
      { stepId: s3Id, startLine: 7, endLine: 8, note: 'Sets flag and sqrt bound' },
      { stepId: s4Id, startLine: 9, endLine: 14, note: 'Divisor scan loop with early BREAK' },
      { stepId: s5Id, startLine: 16, endLine: 20, note: 'Final output branch' },
    ],
    updatedAt: earlier,
  });

  state.testCases.push(
    {
      id: newId('tst'),
      projectId: p1Id,
      ownerId,
      name: 'Smallest prime (2)',
      description: 'Ensures loop bound < 2 outputs PRIME.',
      inputs: ['2'],
      expectedOutput: 'PRIME',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
    {
      id: newId('tst'),
      projectId: p1Id,
      ownerId,
      name: 'Edge case one (1)',
      description: '1 is not considered prime.',
      inputs: ['1'],
      expectedOutput: 'NOT PRIME',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
    {
      id: newId('tst'),
      projectId: p1Id,
      ownerId,
      name: 'Perfect square composite (49)',
      description: 'Verifies inclusive <= limit check catches 7 * 7.',
      inputs: ['49'],
      expectedOutput: 'NOT PRIME',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
    {
      id: newId('tst'),
      projectId: p1Id,
      ownerId,
      name: 'Larger prime (97)',
      description: 'Standard two-digit prime check.',
      inputs: ['97'],
      expectedOutput: 'PRIME',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
  );

  // Starter Project 2: Student Grade Average (draft plan with an intentional subtle bug in pseudocode for review & hints!)
  const p2Id = newId('prj');
  const plan2Id = newId('pln');
  const p2: Project = {
    id: p2Id,
    ownerId,
    name: 'Class Score Average & Pass Count',
    description: 'Read N student scores, calculate the arithmetic mean, and report how many scored 60 or higher.',
    problemStatement:
      'First read an integer N representing the number of students. Then read N numeric scores (0 to 100). Output the average score on line 1 and the count of passing scores (>= 60) on line 2. If N <= 0, output "NO SCORES".',
    type: 'control_flow',
    status: 'active',
    completionCriteria: {
      requireApprovedLogic: true,
      requirePassingTests: true,
      requireNoOpenCriticalIssues: true,
    },
    completedAt: null,
    lastOpenedAt: earlier,
    createdAt: earlier,
    updatedAt: earlier,
  };
  state.projects.push(p2);

  const b1 = newId('stp');
  const b2 = newId('stp');
  const b3 = newId('stp');
  const p2Steps: LogicStep[] = [
    {
      id: b1,
      projectId: p2Id,
      planId: plan2Id,
      ownerId,
      order: 1,
      title: 'Read student count N',
      stepType: 'input',
      explanation: 'Get the total number of exam scores to process.',
      condition: '',
      inputReq: 'Integer N',
      expectedOutput: 'n stored',
      dependencies: [],
      linkedNote: '',
      completed: true,
    },
    {
      id: b2,
      projectId: p2Id,
      planId: plan2Id,
      ownerId,
      order: 2,
      title: 'Accumulate sum and count passes in a loop',
      stepType: 'loop',
      explanation: 'Repeat N times: read a score, add to total, increment passed count if score passes.',
      condition: 'i from 1 to n',
      inputReq: 'n scores',
      expectedOutput: 'total and passCount',
      dependencies: [b1],
      linkedNote: 'Remember to decide whether 60 itself counts as passing.',
      completed: false,
    },
    {
      id: b3,
      projectId: p2Id,
      planId: plan2Id,
      ownerId,
      order: 3,
      title: 'Divide total by N and print results',
      stepType: 'output',
      explanation: 'Calculate average = total / n and output average then passCount.',
      condition: '',
      inputReq: 'total, n, passCount',
      expectedOutput: 'Two output lines',
      dependencies: [b2],
      linkedNote: '',
      completed: false,
    },
  ];
  state.logicSteps.push(...p2Steps);

  state.logicPlans.push({
    id: plan2Id,
    projectId: p2Id,
    ownerId,
    freeFormText:
      'Draft plan ready for AI Logic Review — intentionally missing the N <= 0 guard and explicit accumulator initialization so you can test Review Logic and progressive Logic Hints.',
    currentVersion: 1,
    versions: [],
    status: 'draft',
    aiRecommendation: 'not_reviewed',
    userApprovedAt: null,
    userApprovalNote: '',
    updatedAt: earlier,
  });

  const p2Code = `// Class Score Average (Draft — try running tests or clicking Find Mistakes!)
INPUT n
SET total = 0
SET passCount = 0

FOR i = 1 TO n
  INPUT score
  SET total = total + score
  IF score > 60 THEN
    SET passCount = passCount + 1
  END IF
END FOR

SET avg = total / n
OUTPUT avg
OUTPUT passCount`;

  state.pseudocodeDocuments.push({
    id: newId('doc'),
    projectId: p2Id,
    ownerId,
    content: p2Code,
    currentVersion: 1,
    versions: [{ version: 1, label: 'Initial draft', content: p2Code, createdAt: earlier }],
    stepMappings: [],
    updatedAt: earlier,
  });

  state.testCases.push(
    {
      id: newId('tst'),
      projectId: p2Id,
      ownerId,
      name: 'Boundary score 60',
      description: 'A score of exactly 60 should count as passing.',
      inputs: ['3', '60', '80', '40'],
      expectedOutput: '60\n2',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
    {
      id: newId('tst'),
      projectId: p2Id,
      ownerId,
      name: 'Empty class (N = 0)',
      description: 'Should print NO SCORES instead of dividing by zero.',
      inputs: ['0'],
      expectedOutput: 'NO SCORES',
      lastStatus: 'untested',
      lastActualOutput: '',
      lastError: null,
      lastRunAt: null,
      createdAt: earlier,
    },
  );

  logProgress(ownerId, p1Id, p1.name, 'project_created', 'Added starter project "Prime Number Verifier" with approved logic plan.');
  logProgress(ownerId, p2Id, p2.name, 'project_created', 'Added starter project "Class Score Average & Pass Count" ready for review.');
}
