import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  GripVertical,
  HelpCircle,
  History,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogicFlowCanvas } from '../components/logic/LogicFlowCanvas';
import { ProgressiveHintDrawer } from '../components/shared/ProgressiveHintDrawer';
import {
  Button,
  Dialog,
  EmptyState,
  FieldLabel,
  Input,
  SegmentedTabs,
  Select,
  Textarea,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import {
  AI_REC_META,
  LOGIC_STATUS_META,
  SEVERITY_META,
  STEP_TYPE_LABELS,
  formatShortDateTime,
} from '../lib/format';
import type {
  HintLevel,
  LogicIssue,
  LogicStep,
  LogicStepType,
  ProjectWorkspaceData,
} from '../types/domain';

type DraftStep = Omit<LogicStep, 'projectId' | 'planId' | 'ownerId'>;

interface LogicBuilderPageProps {
  workspace: ProjectWorkspaceData;
  onWorkspaceChange: (next: ProjectWorkspaceData) => void;
  onOpenIde: () => void;
}

const STEP_TYPES = Object.keys(STEP_TYPE_LABELS) as LogicStepType[];

function makeClientStepId(): string {
  return `stp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function LogicBuilderPage({
  workspace,
  onWorkspaceChange,
  onOpenIde,
}: LogicBuilderPageProps) {
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<'combined' | 'steps' | 'writing' | 'canvas'>('combined');
  const [rightTab, setRightTab] = useState<'review' | 'approval' | 'checks'>('review');

  const [problemStatement, setProblemStatement] = useState(workspace.project.problemStatement);
  const [freeFormText, setFreeFormText] = useState(workspace.logicPlan.freeFormText);
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    workspace.logicSteps.map(({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest),
  );
  const [selectedStepId, setSelectedStepId] = useState<string | null>(
    workspace.logicSteps[0]?.id ?? null,
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Undo / redo history stack
  const [past, setPast] = useState<Array<{ steps: DraftStep[]; freeFormText: string }>>([]);
  const [future, setFuture] = useState<Array<{ steps: DraftStep[]; freeFormText: string }>>([]);

  // Save state
  const [saveStatus, setSaveStatus] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const autosaveTimer = useRef<number | null>(null);
  const projectIdRef = useRef(workspace.project.id);

  // Dialogs & review state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [selectedReviewVer, setSelectedReviewVer] = useState<number>(
    workspace.logicReviews[0]?.reviewVersion ?? 0,
  );
  const [activeHintIssueId, setActiveHintIssueId] = useState<string | null>(null);
  const [approvalNote, setApprovalNote] = useState(workspace.logicPlan.userApprovalNote);
  const [approving, setApproving] = useState(false);

  // Reset local editor buffers only when switching to a different project
  useEffect(() => {
    if (projectIdRef.current !== workspace.project.id) {
      projectIdRef.current = workspace.project.id;
      setProblemStatement(workspace.project.problemStatement);
      setFreeFormText(workspace.logicPlan.freeFormText);
      const mapped = workspace.logicSteps.map(
        ({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest,
      );
      setSteps(mapped);
      setSelectedStepId(mapped[0]?.id ?? null);
      setPast([]);
      setFuture([]);
      setSaveStatus('saved');
      setReviewError(null);
      setSelectedReviewVer(workspace.logicReviews[0]?.reviewVersion ?? 0);
      setApprovalNote(workspace.logicPlan.userApprovalNote);
      setActiveHintIssueId(null);
    }
  }, [workspace]);

  const activeReview = useMemo(() => {
    if (workspace.logicReviews.length === 0) return null;
    return (
      workspace.logicReviews.find((r) => r.reviewVersion === selectedReviewVer) ??
      workspace.logicReviews[0]
    );
  }, [workspace.logicReviews, selectedReviewVer]);

  const activeHintIssue: LogicIssue | null = useMemo(() => {
    if (!activeHintIssueId) return null;
    for (const r of workspace.logicReviews) {
      const found = r.issues.find((i) => i.id === activeHintIssueId);
      if (found) return found;
    }
    return null;
  }, [activeHintIssueId, workspace.logicReviews]);

  const activeIssueHints = useMemo(() => {
    if (!activeHintIssueId) return [];
    return workspace.hintHistory
      .filter((h) => h.scope === 'logic' && h.issueId === activeHintIssueId)
      .sort((a, b) => a.level - b.level);
  }, [activeHintIssueId, workspace.hintHistory]);

  const pushHistory = useCallback(
    (nextSteps: DraftStep[], nextFree: string) => {
      setPast((prev) => [...prev.slice(-24), { steps, freeFormText }]);
      setFuture([]);
      setSteps(nextSteps);
      setFreeFormText(nextFree);
      setSaveStatus('dirty');
    },
    [steps, freeFormText],
  );

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setFuture((f) => [{ steps, freeFormText }, ...f.slice(0, 24)]);
    setPast((p) => p.slice(0, -1));
    setSteps(prev.steps);
    setFreeFormText(prev.freeFormText);
    setSaveStatus('dirty');
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((p) => [...p.slice(-24), { steps, freeFormText }]);
    setFuture((f) => f.slice(1));
    setSteps(next.steps);
    setFreeFormText(next.freeFormText);
    setSaveStatus('dirty');
  };

  const persistPlan = useCallback(
    async (opts?: { createSnapshot?: boolean; snapshotLabel?: string; silent?: boolean }) => {
      setSaveStatus('saving');
      try {
        const updated = await api.logic.save(workspace.project.id, {
          freeFormText,
          problemStatement,
          steps: steps.map(({ order: _order, ...rest }) => rest),
          createSnapshot: opts?.createSnapshot,
          snapshotLabel: opts?.snapshotLabel,
        });
        onWorkspaceChange(updated);
        setSaveStatus('saved');
        if (!opts?.silent) {
          pushToast(
            opts?.createSnapshot ? 'Logic plan snapshot saved.' : 'Logic plan saved.',
            'success',
          );
        }
        return updated;
      } catch (err) {
        setSaveStatus('error');
        if (!opts?.silent) {
          pushToast(err instanceof ApiError ? err.message : 'Failed to save logic plan.', 'error');
        }
        return null;
      }
    },
    [freeFormText, onWorkspaceChange, problemStatement, pushToast, steps, workspace.project.id],
  );

  // Safe debounced autosave (1.2s)
  useEffect(() => {
    if (saveStatus !== 'dirty' || user?.preferences.autosaveEnabled === false) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      void persistPlan({ silent: true });
    }, 1200);
    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [saveStatus, persistPlan, user?.preferences.autosaveEnabled]);

  const addStep = (type: LogicStepType = 'processing') => {
    const newStep: DraftStep = {
      id: makeClientStepId(),
      order: steps.length + 1,
      title: '',
      stepType: type,
      explanation: '',
      condition: '',
      inputReq: '',
      expectedOutput: '',
      dependencies: steps.length > 0 ? [steps[steps.length - 1].id] : [],
      linkedNote: '',
      completed: false,
    };
    const next = [...steps, newStep].map((s, idx) => ({ ...s, order: idx + 1 }));
    pushHistory(next, freeFormText);
    setSelectedStepId(newStep.id);
  };

  const duplicateStep = (idx: number) => {
    const src = steps[idx];
    const copy: DraftStep = {
      ...src,
      id: makeClientStepId(),
      title: src.title ? `${src.title} (copy)` : '',
      completed: false,
    };
    const next = [...steps.slice(0, idx + 1), copy, ...steps.slice(idx + 1)].map((s, i) => ({
      ...s,
      order: i + 1,
    }));
    pushHistory(next, freeFormText);
    setSelectedStepId(copy.id);
  };

  const deleteStep = (id: string) => {
    const next = steps
      .filter((s) => s.id !== id)
      .map((s, idx) => ({
        ...s,
        order: idx + 1,
        dependencies: s.dependencies.filter((d) => d !== id),
      }));
    pushHistory(next, freeFormText);
    if (selectedStepId === id) setSelectedStepId(next[0]?.id ?? null);
  };

  const moveStep = (from: number, to: number) => {
    if (to < 0 || to >= steps.length || from === to) return;
    const copy = [...steps];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    pushHistory(
      copy.map((s, idx) => ({ ...s, order: idx + 1 })),
      freeFormText,
    );
  };

  const updateStep = (id: string, patch: Partial<DraftStep>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setSaveStatus('dirty');
  };

  const toggleDependency = (stepId: string, depId: string) => {
    const step = steps.find((s) => s.id === stepId);
    if (!step) return;
    const exists = step.dependencies.includes(depId);
    updateStep(stepId, {
      dependencies: exists
        ? step.dependencies.filter((d) => d !== depId)
        : [...step.dependencies, depId],
    });
  };

  const handleRunLogicReview = async () => {
    setReviewError(null);
    if (saveStatus === 'dirty') {
      const saved = await persistPlan({ silent: true });
      if (!saved) return;
    }
    setReviewing(true);
    setRightTab('review');
    try {
      const res = await api.logic.review(workspace.project.id);
      onWorkspaceChange(res.workspace);
      setSelectedReviewVer(res.review.reviewVersion);
      pushToast(
        `Logic Review v${res.review.reviewVersion} finished (${res.review.issues.length} issue${
          res.review.issues.length === 1 ? '' : 's'
        }).`,
        'info',
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Logic review failed.';
      setReviewError(msg);
      pushToast(msg, 'error');
    } finally {
      setReviewing(false);
    }
  };

  const handleUnlockHint = async (issueId: string, level: HintLevel) => {
    const res = await api.logic.requestHint(workspace.project.id, issueId, level);
    const exists = workspace.hintHistory.some((h) => h.id === res.hint.id);
    if (!exists) {
      onWorkspaceChange({
        ...workspace,
        hintHistory: [...workspace.hintHistory, res.hint],
      });
    }
  };

  const handleResolveIssue = async (issueId: string, resolved: boolean) => {
    const updated = await api.logic.resolveIssue(workspace.project.id, issueId, resolved);
    onWorkspaceChange(updated);
    pushToast(resolved ? 'Issue marked resolved.' : 'Issue reopened.', 'success');
  };

  const handleApproval = async (decision: 'approve' | 'reject' | 'reset_draft') => {
    if (saveStatus === 'dirty') {
      await persistPlan({ silent: true });
    }
    setApproving(true);
    try {
      const updated = await api.logic.approval(workspace.project.id, decision, approvalNote);
      onWorkspaceChange(updated);
      pushToast(
        decision === 'approve'
          ? 'Logic plan manually approved.'
          : decision === 'reject'
            ? 'Plan marked as revisions required.'
            : 'Plan reset to draft.',
        'success',
      );
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to update approval.', 'error');
    } finally {
      setApproving(false);
    }
  };

  const handleRestoreVersion = async (version: number) => {
    try {
      const updated = await api.logic.restoreVersion(workspace.project.id, version);
      onWorkspaceChange(updated);
      setFreeFormText(updated.logicPlan.freeFormText);
      const mapped = updated.logicSteps.map(
        ({ ownerId: _o, projectId: _p, planId: _pl, ...rest }) => rest,
      );
      setSteps(mapped);
      setSelectedStepId(mapped[0]?.id ?? null);
      setSaveStatus('saved');
      setHistoryOpen(false);
      pushToast(`Restored logic plan v${version} (previous state backed up).`, 'success');
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Restore failed.', 'error');
    }
  };

  const statusMeta = LOGIC_STATUS_META[workspace.logicPlan.status];
  const aiMeta = AI_REC_META[workspace.logicPlan.aiRecommendation];
  const completedCount = steps.filter((s) => s.completed).length;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Workspace Toolbar */}
      <div className="px-4 lg:px-6 py-2.5 border-b border-slate-200 dark:border-[#1E2634] bg-white dark:bg-[#11161F] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <SegmentedTabs
            value={mode}
            onChange={setMode}
            options={[
              { value: 'combined', label: 'Combined' },
              { value: 'steps', label: 'Steps', count: steps.length },
              { value: 'writing', label: 'Free Writing' },
              { value: 'canvas', label: 'Flow Canvas' },
            ]}
          />
          <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400">
            <span className={statusMeta.toneClass}>{statusMeta.label}</span>
            <span className="mx-1.5">·</span>
            <span className="font-mono tabular-nums">
              {completedCount}/{steps.length} done
            </span>
            <span className="mx-1.5">·</span>
            <span>
              {saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'dirty'
                  ? 'Unsaved edits'
                  : saveStatus === 'error'
                    ? 'Save failed'
                    : `Saved (v${workspace.logicPlan.currentVersion})`}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleUndo}
            disabled={past.length === 0}
            title="Undo step change"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo step change"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
            <History className="w-3.5 h-3.5" />
            Versions ({workspace.logicPlan.versions.length})
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setSnapshotOpen(true)}>
            <Save className="w-3.5 h-3.5" />
            Save snapshot
          </Button>
          <Button size="sm" variant="primary" onClick={handleRunLogicReview} loading={reviewing}>
            <ShieldCheck className="w-3.5 h-3.5" />
            Review logic
          </Button>
          <Button size="sm" variant="secondary" onClick={onOpenIde}>
            <Code2 className="w-3.5 h-3.5" />
            Open IDE
          </Button>
        </div>
      </div>

      {/* Main Split Workspace: Left Authoring Area | Right Review & Approval Rail */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-12 overflow-hidden">
        {/* Left Authoring Column */}
        <div className="lg:col-span-7 xl:col-span-8 overflow-y-auto px-4 lg:px-6 py-5 space-y-6 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#1E2634]">
          {/* Problem statement context */}
          <details className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] group" open={!problemStatement}>
            <summary className="px-4 py-3 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer flex items-center justify-between select-none">
              <span>Problem statement &amp; constraints</span>
              <span className="text-[11px] font-normal text-slate-400">
                {problemStatement ? `${problemStatement.length} chars` : 'Click to define'}
              </span>
            </summary>
            <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-[#1D2533]">
              <Textarea
                rows={3}
                value={problemStatement}
                onChange={(e) => {
                  setProblemStatement(e.target.value);
                  setSaveStatus('dirty');
                }}
                placeholder="State the problem inputs, outputs, rules, and edge cases..."
              />
            </div>
          </details>

          {/* Visual Flow Canvas Mode */}
          {mode === 'canvas' && (
            <LogicFlowCanvas
              steps={steps}
              selectedStepId={selectedStepId}
              onSelectStep={(id) => {
                setSelectedStepId(id);
                setMode('combined');
              }}
            />
          )}

          {/* Structured Steps Section */}
          {(mode === 'combined' || mode === 'steps') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Structured logic steps
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Break the solution into ordered steps with explicit conditions and dependencies. Drag to reorder.
                  </p>
                </div>
                <Button size="sm" variant="primary" onClick={() => addStep('processing')}>
                  <Plus className="w-3.5 h-3.5" />
                  Add step
                </Button>
              </div>

              {steps.length === 0 ? (
                <EmptyState
                  title="No logic steps yet"
                  description="Start by adding an Input step to capture what the problem gives you."
                  action={
                    <Button size="sm" variant="primary" onClick={() => addStep('input')}>
                      <Plus className="w-3.5 h-3.5" />
                      Add first step
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {steps.map((step, idx) => {
                    const isExpanded = selectedStepId === step.id;
                    const earlierSteps = steps.filter((s) => s.id !== step.id);
                    return (
                      <div
                        key={step.id}
                        draggable
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null && dragIndex !== idx) {
                            moveStep(dragIndex, idx);
                          }
                          setDragIndex(null);
                        }}
                        className={`rounded-xl border bg-white dark:bg-[#11161F] transition-colors ${
                          isExpanded
                            ? 'border-blue-500/60 dark:border-blue-500/50'
                            : 'border-slate-200 dark:border-[#222B3B]'
                        }`}
                      >
                        {/* Step header row */}
                        <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                          <span
                            title="Drag to reorder"
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>

                          <button
                            type="button"
                            onClick={() => updateStep(step.id, { completed: !step.completed })}
                            aria-label={step.completed ? 'Mark step incomplete' : 'Mark step complete'}
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              step.completed
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 hover:border-blue-500'
                            }`}
                          >
                            {step.completed && <Check className="w-3 h-3" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedStepId(isExpanded ? null : step.id)}
                            className="flex-1 min-w-0 text-left flex items-baseline gap-2"
                          >
                            <span className="font-mono tabular-nums text-xs text-slate-400 shrink-0">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {step.title || 'Untitled step'}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              · {STEP_TYPE_LABELS[step.stepType]}
                            </span>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveStep(idx, idx - 1)}
                              disabled={idx === 0}
                              aria-label="Move step up"
                              className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStep(idx, idx + 1)}
                              disabled={idx === steps.length - 1}
                              aria-label="Move step down"
                              className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateStep(idx)}
                              aria-label="Duplicate step"
                              title="Duplicate step"
                              className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteStep(step.id)}
                              aria-label="Delete step"
                              title="Delete step"
                              className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {!isExpanded && (step.explanation || step.condition) && (
                          <div className="px-11 pb-3 text-xs text-slate-500 dark:text-slate-400 truncate">
                            {step.condition ? `Condition: ${step.condition} · ` : ''}
                            {step.explanation}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-[#1D2533] space-y-3">
                            <div className="grid sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <FieldLabel label="Step title" />
                                <Input
                                  value={step.title}
                                  placeholder="What does this step accomplish?"
                                  onChange={(e) => updateStep(step.id, { title: e.target.value })}
                                />
                              </div>
                              <div>
                                <FieldLabel label="Step type" />
                                <Select
                                  value={step.stepType}
                                  onChange={(e) =>
                                    updateStep(step.id, { stepType: e.target.value as LogicStepType })
                                  }
                                >
                                  {STEP_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                      {STEP_TYPE_LABELS[t]}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </div>

                            <div>
                              <FieldLabel label="Explanation & purpose" />
                              <Textarea
                                rows={2}
                                value={step.explanation}
                                placeholder="Explain why this step is needed and how it transforms data..."
                                onChange={(e) =>
                                  updateStep(step.id, { explanation: e.target.value })
                                }
                              />
                            </div>

                            <div className="grid sm:grid-cols-3 gap-3">
                              <div>
                                <FieldLabel label="Condition / rule" hint="Optional" />
                                <Input
                                  value={step.condition}
                                  placeholder="e.g., n <= 0 or i <= limit"
                                  onChange={(e) =>
                                    updateStep(step.id, { condition: e.target.value })
                                  }
                                />
                              </div>
                              <div>
                                <FieldLabel label="Input required" />
                                <Input
                                  value={step.inputReq}
                                  placeholder="e.g., integer n"
                                  onChange={(e) =>
                                    updateStep(step.id, { inputReq: e.target.value })
                                  }
                                />
                              </div>
                              <div>
                                <FieldLabel label="Expected outcome" />
                                <Input
                                  value={step.expectedOutput}
                                  placeholder="e.g., flag updated"
                                  onChange={(e) =>
                                    updateStep(step.id, { expectedOutput: e.target.value })
                                  }
                                />
                              </div>
                            </div>

                            <div>
                              <FieldLabel
                                label="Connected free-form reasoning note"
                                hint="Links explanation to this step"
                              />
                              <Input
                                value={step.linkedNote}
                                placeholder="Edge cases, assumptions, or loop invariants for this step..."
                                onChange={(e) =>
                                  updateStep(step.id, { linkedNote: e.target.value })
                                }
                              />
                            </div>

                            {earlierSteps.length > 0 && (
                              <div>
                                <FieldLabel label="Depends on steps" />
                                <div className="flex flex-wrap gap-1.5">
                                  {earlierSteps.map((other) => {
                                    const linked = step.dependencies.includes(other.id);
                                    return (
                                      <button
                                        key={other.id}
                                        type="button"
                                        onClick={() => toggleDependency(step.id, other.id)}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                                          linked
                                            ? 'bg-blue-600/10 dark:bg-blue-500/20 border-blue-500/50 text-blue-700 dark:text-blue-300'
                                            : 'border-slate-200 dark:border-[#263042] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                                        }`}
                                      >
                                        Step {other.order}
                                        {other.title ? `: ${other.title.slice(0, 18)}` : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Free Writing Mode */}
          {(mode === 'combined' || mode === 'writing') && (
            <section className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Free-form reasoning notes
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {freeFormText.trim() ? `${freeFormText.trim().split(/\s+/).length} words` : '0 words'}
                </span>
              </div>
              <Textarea
                rows={mode === 'writing' ? 14 : 5}
                value={freeFormText}
                onChange={(e) => {
                  setFreeFormText(e.target.value);
                  setSaveStatus('dirty');
                }}
                placeholder="Write out your intuition, alternative approaches, assumptions, edge cases, and complexity thoughts in natural language..."
              />
            </section>
          )}
        </div>

        {/* Right Column: AI Logic Review, 12-Point Checks & Separate Manual Approval */}
        <aside className="lg:col-span-5 xl:col-span-4 flex flex-col min-h-0 bg-white dark:bg-[#11161F]">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1E2634] flex items-center justify-between gap-2 shrink-0">
            <SegmentedTabs
              value={rightTab}
              onChange={setRightTab}
              options={[
                {
                  value: 'review',
                  label: 'Issues',
                  count: activeReview ? activeReview.issues.filter((i) => !i.resolved).length : 0,
                },
                { value: 'checks', label: '12 Checks' },
                { value: 'approval', label: 'Approval' },
              ]}
            />
            {workspace.logicReviews.length > 1 && (
              <select
                aria-label="Select logic review version"
                value={activeReview?.reviewVersion ?? ''}
                onChange={(e) => setSelectedReviewVer(Number(e.target.value))}
                className="h-7 px-2 text-[11px] font-mono rounded-md border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0D1118] text-slate-700 dark:text-slate-300"
              >
                {workspace.logicReviews.map((r) => (
                  <option key={r.id} value={r.reviewVersion}>
                    Review v{r.reviewVersion}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {reviewError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {reviewError}
              </div>
            )}

            {/* Review Issues Tab */}
            {rightTab === 'review' && (
              <>
                {!activeReview ? (
                  <EmptyState
                    title="No logic review yet"
                    description="Submit your logic plan for independent AI analysis across 12 algorithmic reasoning criteria."
                    action={
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={handleRunLogicReview}
                        loading={reviewing}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Review logic
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          Review v{activeReview.reviewVersion} · {formatShortDateTime(activeReview.createdAt)}
                        </span>
                        <span className={AI_REC_META[activeReview.aiRecommendation].toneClass}>
                          {AI_REC_META[activeReview.aiRecommendation].label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        {activeReview.summary}
                      </p>
                      {activeReview.strengths.length > 0 && (
                        <ul className="pt-1.5 border-t border-slate-200 dark:border-[#1E2634] space-y-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                          {activeReview.strengths.map((s, i) => (
                            <li key={i}>+ {s}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Comparison with previous review version */}
                    {(activeReview.resolvedFromPrevious.length > 0 ||
                      activeReview.remainingFromPrevious.length > 0) && (
                      <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] p-3 space-y-2 text-[11px]">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Changes since Review v{activeReview.reviewVersion - 1}
                        </p>
                        {activeReview.resolvedFromPrevious.map((r, i) => (
                          <p key={`res-${i}`} className="text-emerald-600 dark:text-emerald-400">
                            Resolved: {r}
                          </p>
                        ))}
                        {activeReview.remainingFromPrevious.map((r, i) => (
                          <p key={`rem-${i}`} className="text-amber-600 dark:text-amber-400">
                            Remaining: {r}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Individual Logic Issues with independent Get Logic Hint buttons */}
                    {activeReview.issues.length === 0 ? (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-xs text-emerald-800 dark:text-emerald-300">
                        No logical flaws were detected in this review. Switch to the Approval tab to manually sign off on your plan.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeReview.issues.map((issue) => {
                          const sev = SEVERITY_META[issue.severity];
                          const unlockedCount = workspace.hintHistory.filter(
                            (h) => h.scope === 'logic' && h.issueId === issue.id,
                          ).length;
                          return (
                            <div
                              key={issue.id}
                              className={`rounded-lg border p-3.5 space-y-2 transition-opacity ${
                                issue.resolved
                                  ? 'border-slate-200 dark:border-[#1E2634] opacity-60'
                                  : 'border-slate-200 dark:border-[#263042] bg-white dark:bg-[#141A25]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={sev.toneClass}>{sev.label}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {issue.category}
                                  </span>
                                  {issue.relatedStepOrder && (
                                    <>
                                      <span className="text-slate-400">·</span>
                                      <span className="font-mono text-slate-500 dark:text-slate-400">
                                        Step {issue.relatedStepOrder}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {issue.resolved && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    Resolved
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                                {issue.explanation}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                Focus: {issue.recommendedFocus}
                              </p>
                              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-[#1E2634]">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setActiveHintIssueId(issue.id)}
                                >
                                  <HelpCircle className="w-3.5 h-3.5" />
                                  Get logic hint{unlockedCount > 0 ? ` (${unlockedCount}/4)` : ''}
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => handleResolveIssue(issue.id, !issue.resolved)}
                                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                                >
                                  {issue.resolved ? 'Reopen' : 'Mark resolved'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* 12 Reasoning Criteria Checks Tab */}
            {rightTab === 'checks' && (
              <>
                {!activeReview ? (
                  <EmptyState
                    title="Run a review to see all 12 checks"
                    description="Covers understanding, inputs, outputs, correctness, order, completeness, conditions, loop termination, edge cases, contradictions, redundancy, and dependencies."
                  />
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-[#1E2634] border border-slate-200 dark:border-[#222B3B] rounded-lg">
                    {activeReview.checks.map((chk, idx) => (
                      <div key={idx} className="px-3.5 py-2.5 space-y-0.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {idx + 1}. {chk.criterion}
                          </span>
                          <span
                            className={`text-[11px] font-medium whitespace-nowrap ${
                              chk.status === 'pass'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : chk.status === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {chk.status === 'pass'
                              ? 'Pass'
                              : chk.status === 'warning'
                                ? 'Warning'
                                : 'Needs work'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {chk.note}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Separate Manual Approval Workflow Tab */}
            {rightTab === 'approval' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">AI recommendation</span>
                    <span className={aiMeta.toneClass}>{aiMeta.label}</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#1E2634]">
                    <span className="text-slate-500 dark:text-slate-400">Your approval status</span>
                    <span className={statusMeta.toneClass}>{statusMeta.label}</span>
                  </div>
                  {workspace.logicPlan.userApprovedAt && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Approved on {formatShortDateTime(workspace.logicPlan.userApprovedAt)}
                    </p>
                  )}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  AI analysis is advisory only. You remain responsible for verifying your plan and granting final approval before translating it into pseudocode.
                </p>

                <div>
                  <FieldLabel htmlFor="approval-note" label="Your approval or revision note" />
                  <Textarea
                    id="approval-note"
                    rows={3}
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Document edge cases verified or revisions planned..."
                  />
                </div>

                <div className="space-y-2">
                  <Button
                    variant="primary"
                    className="w-full"
                    loading={approving}
                    onClick={() => handleApproval('approve')}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve final logic plan
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={approving}
                      onClick={() => handleApproval('reject')}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Needs revisions
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={approving}
                      onClick={() => handleApproval('reset_draft')}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset to draft
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Save Snapshot Dialog */}
      <Dialog
        open={snapshotOpen}
        onClose={() => setSnapshotOpen(false)}
        title="Save logic version snapshot"
        description="Preserves the exact current steps and free-form notes so you can restore later."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSnapshotOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await persistPlan({
                  createSnapshot: true,
                  snapshotLabel: snapshotLabel.trim() || undefined,
                });
                setSnapshotLabel('');
                setSnapshotOpen(false);
              }}
            >
              Save snapshot
            </Button>
          </>
        }
      >
        <FieldLabel htmlFor="snap-label" label="Snapshot label" hint="Optional" />
        <Input
          id="snap-label"
          placeholder={`e.g., Added N <= 0 edge case check`}
          value={snapshotLabel}
          onChange={(e) => setSnapshotLabel(e.target.value)}
          maxLength={80}
        />
      </Dialog>

      {/* Version History Dialog */}
      <Dialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Logic plan version history"
        description="Restoring automatically backs up your current plan first."
        maxWidth="max-w-lg"
      >
        {workspace.logicPlan.versions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
            No snapshots saved yet. Use Save snapshot to record milestones before major revisions.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-[#1E2634]">
            {workspace.logicPlan.versions.map((ver) => (
              <div key={ver.version} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    v{ver.version} · {ver.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {ver.steps.length} steps · {formatShortDateTime(ver.createdAt)}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => handleRestoreVersion(ver.version)}>
                  Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </Dialog>

      {/* Isolated Logic Hint Drawer */}
      <ProgressiveHintDrawer
        issue={
          activeHintIssue
            ? {
                id: activeHintIssue.id,
                scope: 'logic',
                category: activeHintIssue.category,
                severity: activeHintIssue.severity,
                isConfirmedError: activeHintIssue.isConfirmedError,
                locationLabel: activeHintIssue.relatedStepOrder
                  ? `Step ${activeHintIssue.relatedStepOrder}: ${activeHintIssue.relatedStepTitle}`
                  : activeHintIssue.relatedStepTitle,
                summary: activeHintIssue.explanation,
                whyProblem: activeHintIssue.whyIncorrect,
                expectedOrConsequenceLabel: 'Consequences if unaddressed',
                expectedOrConsequence: activeHintIssue.consequences,
                actualOrFocusLabel: 'Recommended focus area',
                actualOrFocus: activeHintIssue.recommendedFocus,
                resolved: activeHintIssue.resolved,
              }
            : null
        }
        hints={activeIssueHints}
        onClose={() => setActiveHintIssueId(null)}
        onUnlockHint={handleUnlockHint}
        onToggleResolved={handleResolveIssue}
      />
    </div>
  );
}
