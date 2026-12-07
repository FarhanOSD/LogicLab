import type {
  AiReadinessRecommendation,
  IssueSeverity,
  LogicApprovalStatus,
  LogicStepType,
  ProjectStatus,
  ProjectType,
} from '../types/domain';

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  algorithm: 'Algorithm',
  data_structure: 'Data Structure',
  math_logic: 'Math & Logic',
  string_processing: 'String Processing',
  control_flow: 'Control Flow',
  general: 'General',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  completed: 'Completed',
  archived: 'Archived',
};

export const LOGIC_STATUS_META: Record<
  LogicApprovalStatus,
  { label: string; toneClass: string }
> = {
  draft: { label: 'Draft', toneClass: 'text-slate-500 dark:text-slate-400' },
  submitted_for_review: { label: 'Submitted', toneClass: 'text-blue-600 dark:text-blue-400' },
  reviewing: { label: 'Reviewing', toneClass: 'text-blue-600 dark:text-blue-400' },
  needs_improvement: { label: 'Needs Improvement', toneClass: 'text-amber-600 dark:text-amber-400' },
  ready_for_user_approval: { label: 'Ready for Approval', toneClass: 'text-emerald-600 dark:text-emerald-400' },
  approved_by_user: { label: 'Approved by You', toneClass: 'text-emerald-600 dark:text-emerald-400 font-medium' },
  revisions_required: { label: 'Revisions Required', toneClass: 'text-red-600 dark:text-red-400' },
};

export const AI_REC_META: Record<
  AiReadinessRecommendation,
  { label: string; toneClass: string }
> = {
  not_reviewed: { label: 'Not yet reviewed', toneClass: 'text-slate-500 dark:text-slate-400' },
  needs_improvement: { label: 'AI suggests revisions', toneClass: 'text-amber-600 dark:text-amber-400' },
  ready_for_user_approval: { label: 'AI recommends ready', toneClass: 'text-emerald-600 dark:text-emerald-400' },
};

export const STEP_TYPE_LABELS: Record<LogicStepType, string> = {
  input: 'Input',
  processing: 'Processing',
  decision: 'Decision',
  loop: 'Loop',
  output: 'Output',
  validation: 'Validation',
  storage: 'Storage',
  custom: 'Custom',
};

export const SEVERITY_META: Record<IssueSeverity, { label: string; toneClass: string }> = {
  critical: { label: 'Critical', toneClass: 'text-red-600 dark:text-red-400 font-semibold' },
  major: { label: 'Major', toneClass: 'text-amber-600 dark:text-amber-400 font-semibold' },
  minor: { label: 'Minor', toneClass: 'text-blue-600 dark:text-blue-400 font-medium' },
  suggestion: { label: 'Suggestion', toneClass: 'text-slate-500 dark:text-slate-400 font-medium' },
};

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatShortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
