import type { ExecutionStatus } from '../interpreter/interpreter.ts';
import type { InterpreterDiagnostic } from '../interpreter/tokens.ts';

export type ThemePreference = 'dark' | 'light';

export interface UserPreferences {
  theme: ThemePreference;
  editorFontSize: number;
  autosaveEnabled: boolean;
  wordWrap: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  isGuest: boolean;
  preferences: UserPreferences;
  createdAt: string;
}

export type ProjectType =
  | 'algorithm'
  | 'data_structure'
  | 'math_logic'
  | 'string_processing'
  | 'control_flow'
  | 'general';

export type ProjectStatus = 'active' | 'completed' | 'archived';

export interface CompletionCriteria {
  requireApprovedLogic: boolean;
  requirePassingTests: boolean;
  requireNoOpenCriticalIssues: boolean;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  problemStatement: string;
  type: ProjectType;
  status: ProjectStatus;
  completionCriteria: CompletionCriteria;
  completedAt: string | null;
  lastOpenedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type LogicStepType =
  | 'input'
  | 'processing'
  | 'decision'
  | 'loop'
  | 'output'
  | 'validation'
  | 'storage'
  | 'custom';

export interface LogicStep {
  id: string;
  projectId: string;
  planId: string;
  ownerId: string;
  order: number;
  title: string;
  stepType: LogicStepType;
  explanation: string;
  condition: string;
  inputReq: string;
  expectedOutput: string;
  dependencies: string[];
  linkedNote: string;
  completed: boolean;
}

export type LogicApprovalStatus =
  | 'draft'
  | 'submitted_for_review'
  | 'reviewing'
  | 'needs_improvement'
  | 'ready_for_user_approval'
  | 'approved_by_user'
  | 'revisions_required';

export type AiReadinessRecommendation = 'not_reviewed' | 'needs_improvement' | 'ready_for_user_approval';

export interface LogicPlanSnapshot {
  version: number;
  label: string;
  createdAt: string;
  freeFormText: string;
  steps: Array<Omit<LogicStep, 'ownerId' | 'projectId' | 'planId'>>;
}

export interface LogicPlan {
  id: string;
  projectId: string;
  ownerId: string;
  freeFormText: string;
  currentVersion: number;
  versions: LogicPlanSnapshot[];
  status: LogicApprovalStatus;
  aiRecommendation: AiReadinessRecommendation;
  userApprovedAt: string | null;
  userApprovalNote: string;
  updatedAt: string;
}

export type IssueSeverity = 'critical' | 'major' | 'minor' | 'suggestion';

export type LogicIssueCategory =
  | 'Problem Understanding'
  | 'Missing Input'
  | 'Missing Output'
  | 'Incorrect Logic'
  | 'Incorrect Order'
  | 'Missing Step'
  | 'Incomplete Condition'
  | 'Loop Termination'
  | 'Edge Case'
  | 'Contradictory Assumption'
  | 'Unnecessary Step'
  | 'Dependency Issue';

export interface LogicIssue {
  id: string;
  relatedStepOrder: number | null;
  relatedStepTitle: string;
  category: LogicIssueCategory;
  severity: IssueSeverity;
  isConfirmedError: boolean;
  explanation: string;
  whyIncorrect: string;
  consequences: string;
  recommendedFocus: string;
  resolved: boolean;
  resolvedAt: string | null;
}

export interface LogicCheckItem {
  criterion: string;
  status: 'pass' | 'warning' | 'fail';
  note: string;
}

export interface LogicReview {
  id: string;
  projectId: string;
  ownerId: string;
  planVersion: number;
  reviewVersion: number;
  summary: string;
  aiRecommendation: 'needs_improvement' | 'ready_for_user_approval';
  strengths: string[];
  checks: LogicCheckItem[];
  issues: LogicIssue[];
  resolvedFromPrevious: string[];
  remainingFromPrevious: string[];
  createdAt: string;
}

export interface StepCodeMapping {
  stepId: string;
  startLine: number;
  endLine: number;
  note: string;
}

export interface PseudocodeSnapshot {
  version: number;
  label: string;
  content: string;
  createdAt: string;
}

export interface PseudocodeDocument {
  id: string;
  projectId: string;
  ownerId: string;
  content: string;
  currentVersion: number;
  versions: PseudocodeSnapshot[];
  stepMappings: StepCodeMapping[];
  updatedAt: string;
}

export interface TestCase {
  id: string;
  projectId: string;
  ownerId: string;
  name: string;
  description: string;
  inputs: string[];
  expectedOutput: string;
  lastStatus: 'untested' | 'passed' | 'failed' | 'error';
  lastActualOutput: string;
  lastError: string | null;
  lastRunAt: string | null;
  createdAt: string;
}

export interface ExecutionResultRecord {
  id: string;
  projectId: string;
  ownerId: string;
  mode: 'manual' | 'test_suite';
  status: ExecutionStatus;
  inputs: string[];
  outputText: string;
  errors: InterpreterDiagnostic[];
  warnings: InterpreterDiagnostic[];
  variables: Record<string, string>;
  stepCount: number;
  loopIterations: number;
  durationMs: number;
  testSummary?: {
    total: number;
    passed: number;
    failed: number;
    errors: number;
  };
  createdAt: string;
}

export type PseudocodeIssueCategory =
  | 'Syntax Error'
  | 'Semantic Error'
  | 'Runtime Error'
  | 'Logical Error'
  | 'Edge Case Failure'
  | 'Inefficient Approach'
  | 'Missing Validation';

export interface PseudocodeIssue {
  id: string;
  source: 'deterministic' | 'ai';
  category: PseudocodeIssueCategory;
  severity: IssueSeverity;
  isConfirmedError: boolean;
  line: number | null;
  column: number | null;
  description: string;
  whyProblem: string;
  expectedBehavior: string;
  actualBehavior: string;
  resolved: boolean;
  resolvedAt: string | null;
}

export interface PseudocodeReview {
  id: string;
  projectId: string;
  ownerId: string;
  documentVersion: number;
  reviewVersion: number;
  summary: string;
  strengths: string[];
  deterministicErrorCount: number;
  aiIssueCount: number;
  issues: PseudocodeIssue[];
  createdAt: string;
}

export type HintScope = 'pseudocode' | 'logic';
export type HintLevel = 1 | 2 | 3 | 4;

export interface HintHistoryEntry {
  id: string;
  projectId: string;
  ownerId: string;
  scope: HintScope;
  issueId: string;
  level: HintLevel;
  levelLabel: string;
  title: string;
  content: string;
  guidingQuestion: string;
  createdAt: string;
}

export type ProgressEventType =
  | 'project_created'
  | 'logic_saved'
  | 'logic_reviewed'
  | 'logic_approved'
  | 'logic_rejected'
  | 'code_saved'
  | 'code_executed'
  | 'tests_run'
  | 'code_reviewed'
  | 'hint_viewed'
  | 'issue_resolved'
  | 'project_completed';

export interface ProgressEvent {
  id: string;
  ownerId: string;
  projectId: string;
  projectName: string;
  type: ProgressEventType;
  detail: string;
  createdAt: string;
}

export interface ProjectSummary extends Project {
  stepCount: number;
  completedStepCount: number;
  logicStatus: LogicApprovalStatus;
  aiRecommendation: AiReadinessRecommendation;
  testCount: number;
  testsPassedCount: number;
  openLogicIssues: number;
  openCodeIssues: number;
  progressPercent: number;
  lastExecutionStatus: ExecutionStatus | null;
}

export interface ProjectWorkspaceData {
  project: Project;
  logicPlan: LogicPlan;
  logicSteps: LogicStep[];
  logicReviews: LogicReview[];
  pseudocodeDocument: PseudocodeDocument;
  testCases: TestCase[];
  executionResults: ExecutionResultRecord[];
  pseudocodeReviews: PseudocodeReview[];
  hintHistory: HintHistoryEntry[];
  completionCheck: {
    logicApproved: boolean;
    testsPassing: boolean;
    noOpenCriticalIssues: boolean;
    canComplete: boolean;
  };
}

export interface LearningAnalytics {
  totals: {
    projectsTotal: number;
    projectsActive: number;
    projectsCompleted: number;
    projectsArchived: number;
    pendingReviews: number;
    plansReviewed: number;
    plansApproved: number;
    programsExecuted: number;
    testsTotal: number;
    testsPassed: number;
    issuesDetected: number;
    issuesResolved: number;
    hintsViewed: number;
  };
  hintsByLevel: Array<{ level: HintLevel; label: string; logicCount: number; codeCount: number }>;
  issuesByCategory: Array<{ category: string; count: number; resolved: number }>;
  dailyActivity: Array<{ date: string; label: string; count: number }>;
  recentEvents: ProgressEvent[];
  recentProjects: ProjectSummary[];
}
