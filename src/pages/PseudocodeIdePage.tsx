import {
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  HelpCircle,
  History,
  Link2,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  Undo2,
  WrapText,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PseudocodeEditor } from '../components/ide/PseudocodeEditor';
import { ProgressiveHintDrawer } from '../components/shared/ProgressiveHintDrawer';
import {
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FieldLabel,
  Input,
  SegmentedTabs,
  Textarea,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  BUILTIN_FUNCTION_NAMES,
  LANGUAGE_REFERENCE,
  analyzePseudocode,
} from '../interpreter/index';
import type { ExecutionOutput } from '../interpreter/index';
import { api, ApiError } from '../lib/api';
import {
  LOGIC_STATUS_META,
  SEVERITY_META,
  STEP_TYPE_LABELS,
  formatShortDateTime,
} from '../lib/format';
import type {
  HintLevel,
  ProjectWorkspaceData,
  PseudocodeIssue,
  StepCodeMapping,
  TestCase,
} from '../types/domain';

interface PseudocodeIdePageProps {
  workspace: ProjectWorkspaceData;
  onWorkspaceChange: (next: ProjectWorkspaceData) => void;
  onOpenLogic: () => void;
}

export function PseudocodeIdePage({
  workspace,
  onWorkspaceChange,
  onOpenLogic,
}: PseudocodeIdePageProps) {
  const { user, updatePreferences } = useAuth();
  const { pushToast } = useToast();

  const [code, setCode] = useState(workspace.pseudocodeDocument.content);
  const [stepMappings, setStepMappings] = useState<StepCodeMapping[]>(
    workspace.pseudocodeDocument.stepMappings,
  );
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');

  // Editor preferences
  const [fontSize, setFontSize] = useState(user?.preferences.editorFontSize ?? 14);
  const [wordWrap, setWordWrap] = useState(user?.preferences.wordWrap ?? false);
  const [findOpen, setFindOpen] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [jumpRequest, setJumpRequest] = useState<{ line: number; seq: number } | null>(null);
  const [highlightedRange, setHighlightedRange] = useState<{ start: number; end: number } | null>(
    null,
  );

  // Panels & resizable right width (percentage 28..60)
  const [showLogicRail, setShowLogicRail] = useState(true);
  const [rightWidthPct, setRightWidthPct] = useState(40);
  const [rightTab, setRightTab] = useState<'console' | 'tests' | 'review'>('console');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  // Execution state
  const [stdinText, setStdinText] = useState(() => {
    const firstTest = workspace.testCases[0];
    return firstTest ? firstTest.inputs.join('\n') : '';
  });
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<ExecutionOutput | null>(null);
  const [quickMissingVal, setQuickMissingVal] = useState('');

  // Test case creation/editing state
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<TestCase | null>(null);
  const [tcName, setTcName] = useState('');
  const [tcDesc, setTcDesc] = useState('');
  const [tcInputs, setTcInputs] = useState('');
  const [tcExpected, setTcExpected] = useState('');
  const [runningTests, setRunningTests] = useState(false);

  // Review & Hint state
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [selectedReviewVer, setSelectedReviewVer] = useState<number>(
    workspace.pseudocodeReviews[0]?.reviewVersion ?? 0,
  );
  const [activeHintIssueId, setActiveHintIssueId] = useState<string | null>(null);

  // Utility dialogs
  const [historyOpen, setHistoryOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [mappingStepId, setMappingStepId] = useState<string | null>(null);
  const [mapStart, setMapStart] = useState(1);
  const [mapEnd, setMapEnd] = useState(1);
  const [mapNote, setMapNote] = useState('');

  const projectIdRef = useRef(workspace.project.id);
  const autosaveTimer = useRef<number | null>(null);

  // Reset editor state when active project changes
  useEffect(() => {
    if (projectIdRef.current !== workspace.project.id) {
      projectIdRef.current = workspace.project.id;
      setCode(workspace.pseudocodeDocument.content);
      setStepMappings(workspace.pseudocodeDocument.stepMappings);
      setUndoStack([]);
      setRedoStack([]);
      setSaveStatus('saved');
      setLastRun(null);
      setReviewError(null);
      setSelectedReviewVer(workspace.pseudocodeReviews[0]?.reviewVersion ?? 0);
      setActiveHintIssueId(null);
      setHighlightedRange(null);
      setStdinText(workspace.testCases[0]?.inputs.join('\n') ?? '');
    }
  }, [workspace]);

  // Resizable right pane drag handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const fromRight = rect.right - e.clientX;
      const pct = Math.max(26, Math.min(58, (fromRight / rect.width) * 100));
      setRightWidthPct(pct);
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Deterministic live static analysis (instant syntax & semantic markers as you type)
  const liveAnalysis = useMemo(() => analyzePseudocode(code), [code]);

  const activeReview = useMemo(() => {
    if (workspace.pseudocodeReviews.length === 0) return null;
    return (
      workspace.pseudocodeReviews.find((r) => r.reviewVersion === selectedReviewVer) ??
      workspace.pseudocodeReviews[0]
    );
  }, [workspace.pseudocodeReviews, selectedReviewVer]);

  const activeHintIssue: PseudocodeIssue | null = useMemo(() => {
    if (!activeHintIssueId) return null;
    for (const r of workspace.pseudocodeReviews) {
      const found = r.issues.find((i) => i.id === activeHintIssueId);
      if (found) return found;
    }
    return null;
  }, [activeHintIssueId, workspace.pseudocodeReviews]);

  const activeIssueHints = useMemo(() => {
    if (!activeHintIssueId) return [];
    return workspace.hintHistory
      .filter((h) => h.scope === 'pseudocode' && h.issueId === activeHintIssueId)
      .sort((a, b) => a.level - b.level);
  }, [activeHintIssueId, workspace.hintHistory]);

  // Combine deterministic syntax/semantic/runtime markers + unresolved AI issue markers
  const lineMarkers = useMemo(() => {
    const map = new Map<number, { severity: 'error' | 'warning' | 'ai'; message: string }>();
    if (activeReview) {
      for (const issue of activeReview.issues) {
        if (!issue.resolved && issue.line) {
          map.set(issue.line, { severity: 'ai', message: `[${issue.category}] ${issue.description}` });
        }
      }
    }
    for (const diag of liveAnalysis.allDiagnostics) {
      if (diag.severity === 'error' || !map.has(diag.line)) {
        map.set(diag.line, {
          severity: diag.severity === 'error' ? 'error' : 'warning',
          message: diag.message,
        });
      }
    }
    if (lastRun && lastRun.errors.length > 0) {
      for (const err of lastRun.errors) {
        map.set(err.line, { severity: 'error', message: err.message });
      }
    }
    return map;
  }, [activeReview, liveAnalysis.allDiagnostics, lastRun]);

  const updateCode = (next: string) => {
    if (next === code) return;
    setUndoStack((prev) => [...prev.slice(-40), code]);
    setRedoStack([]);
    setCode(next);
    setSaveStatus('dirty');
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [code, ...r.slice(0, 40)]);
    setUndoStack((u) => u.slice(0, -1));
    setCode(prev);
    setSaveStatus('dirty');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setUndoStack((u) => [...u.slice(-40), code]);
    setRedoStack((r) => r.slice(1));
    setCode(next);
    setSaveStatus('dirty');
  };

  const persistCode = useCallback(
    async (opts?: {
      createSnapshot?: boolean;
      snapshotLabel?: string;
      silent?: boolean;
      mappings?: StepCodeMapping[];
    }) => {
      setSaveStatus('saving');
      try {
        const res = await api.pseudocode.save(workspace.project.id, {
          content: code,
          stepMappings: opts?.mappings ?? stepMappings,
          createSnapshot: opts?.createSnapshot,
          snapshotLabel: opts?.snapshotLabel,
        });
        onWorkspaceChange({
          ...workspace,
          pseudocodeDocument: res.pseudocodeDocument,
        });
        setSaveStatus('saved');
        if (!opts?.silent) {
          pushToast(
            opts?.createSnapshot ? 'Pseudocode snapshot saved.' : 'Pseudocode saved.',
            'success',
          );
        }
        return true;
      } catch (err) {
        setSaveStatus('error');
        if (!opts?.silent) {
          pushToast(err instanceof ApiError ? err.message : 'Failed to save pseudocode.', 'error');
        }
        return false;
      }
    },
    [code, onWorkspaceChange, pushToast, stepMappings, workspace],
  );

  // Debounced autosave (1.2s)
  useEffect(() => {
    if (saveStatus !== 'dirty' || user?.preferences.autosaveEnabled === false) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      void persistCode({ silent: true });
    }, 1200);
    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [saveStatus, persistCode, user?.preferences.autosaveEnabled]);

  const jumpToLine = (line: number, endLine?: number) => {
    setJumpRequest({ line, seq: Date.now() });
    if (endLine && endLine >= line) {
      setHighlightedRange({ start: line, end: endLine });
    } else {
      setHighlightedRange({ start: line, end: line });
    }
  };

  const parseStdinLines = (raw: string): string[] => {
    if (!raw.length) return [];
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  };

  const handleRun = async (overrideStdin?: string) => {
    setRunning(true);
    setRightTab('console');
    const sourceStdin = overrideStdin !== undefined ? overrideStdin : stdinText;
    const inputs = parseStdinLines(sourceStdin);
    try {
      const res = await api.pseudocode.execute(workspace.project.id, { code, inputs });
      setLastRun(res.execution);
      onWorkspaceChange({
        ...workspace,
        pseudocodeDocument: { ...workspace.pseudocodeDocument, content: code },
        executionResults: [res.record, ...workspace.executionResults].slice(0, 30),
      });
      setSaveStatus('saved');
      if (res.execution.status === 'missing_input') {
        setQuickMissingVal('');
      }
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Execution failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleRunTests = async (singleTestId?: string) => {
    setRunningTests(true);
    setRightTab('tests');
    try {
      const res = await api.tests.run(workspace.project.id, code, singleTestId);
      onWorkspaceChange(res.workspace);
      pushToast(
        `Tests finished: ${res.suite.passed}/${res.suite.total} passed.`,
        res.suite.passed === res.suite.total ? 'success' : 'info',
      );
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Failed to run tests.', 'error');
    } finally {
      setRunningTests(false);
    }
  };

  const handleFindMistakes = async () => {
    setReviewError(null);
    setReviewing(true);
    setRightTab('review');
    try {
      const res = await api.pseudocode.review(workspace.project.id, code);
      onWorkspaceChange(res.workspace);
      setSelectedReviewVer(res.review.reviewVersion);
      setSaveStatus('saved');
      pushToast(
        `Review v${res.review.reviewVersion} complete (${res.review.issues.length} issue${
          res.review.issues.length === 1 ? '' : 's'
        }).`,
        'info',
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Pseudocode review failed.';
      setReviewError(msg);
      pushToast(msg, 'error');
    } finally {
      setReviewing(false);
    }
  };

  const handleUnlockHint = async (issueId: string, level: HintLevel) => {
    const res = await api.pseudocode.requestHint(workspace.project.id, issueId, level);
    if (!workspace.hintHistory.some((h) => h.id === res.hint.id)) {
      onWorkspaceChange({
        ...workspace,
        hintHistory: [...workspace.hintHistory, res.hint],
      });
    }
  };

  const handleResolveIssue = async (issueId: string, resolved: boolean) => {
    const updated = await api.pseudocode.resolveIssue(workspace.project.id, issueId, resolved);
    onWorkspaceChange(updated);
    pushToast(resolved ? 'Issue marked resolved.' : 'Issue reopened.', 'success');
  };

  const openNewTestModal = () => {
    setEditingTest(null);
    setTcName('');
    setTcDesc('');
    setTcInputs('');
    setTcExpected('');
    setTestModalOpen(true);
  };

  const openEditTestModal = (tc: TestCase) => {
    setEditingTest(tc);
    setTcName(tc.name);
    setTcDesc(tc.description);
    setTcInputs(tc.inputs.join('\n'));
    setTcExpected(tc.expectedOutput);
    setTestModalOpen(true);
  };

  const submitTestCase = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name: tcName.trim(),
      description: tcDesc.trim(),
      inputs: parseStdinLines(tcInputs),
      expectedOutput: tcExpected,
    };
    try {
      if (editingTest) {
        const res = await api.tests.update(workspace.project.id, editingTest.id, payload);
        onWorkspaceChange({
          ...workspace,
          testCases: workspace.testCases.map((t) => (t.id === editingTest.id ? res.testCase : t)),
        });
        pushToast('Test case updated.', 'success');
      } else {
        const res = await api.tests.create(workspace.project.id, payload);
        onWorkspaceChange({
          ...workspace,
          testCases: [...workspace.testCases, res.testCase],
        });
        pushToast('Test case added.', 'success');
      }
      setTestModalOpen(false);
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to save test case.', 'error');
    }
  };

  const deleteTestCase = async (tcId: string) => {
    try {
      await api.tests.remove(workspace.project.id, tcId);
      onWorkspaceChange({
        ...workspace,
        testCases: workspace.testCases.filter((t) => t.id !== tcId),
      });
      pushToast('Test case removed.', 'info');
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to delete test case.', 'error');
    }
  };

  const saveStepMapping = async () => {
    if (!mappingStepId) return;
    const next = [
      ...stepMappings.filter((m) => m.stepId !== mappingStepId),
      {
        stepId: mappingStepId,
        startLine: Math.max(1, mapStart),
        endLine: Math.max(mapStart, mapEnd),
        note: mapNote.trim(),
      },
    ];
    setStepMappings(next);
    setMappingStepId(null);
    await persistCode({ silent: true, mappings: next });
    pushToast('Logic step mapped to lines.', 'success');
  };

  const removeStepMapping = async (stepId: string) => {
    const next = stepMappings.filter((m) => m.stepId !== stepId);
    setStepMappings(next);
    setHighlightedRange(null);
    await persistCode({ silent: true, mappings: next });
  };

  const handleRestoreVersion = async (version: number) => {
    try {
      const updated = await api.pseudocode.restoreVersion(workspace.project.id, version);
      onWorkspaceChange(updated);
      setCode(updated.pseudocodeDocument.content);
      setSaveStatus('saved');
      setHistoryOpen(false);
      pushToast(`Restored pseudocode v${version} (previous draft backed up).`, 'success');
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to restore version.', 'error');
    }
  };

  const handleToggleProjectComplete = async (reopen: boolean) => {
    setCompleting(true);
    try {
      const updated = await api.projects.complete(workspace.project.id, reopen);
      onWorkspaceChange(updated);
      setCompletionOpen(false);
      pushToast(reopen ? 'Project reopened.' : 'Project marked complete!', 'success');
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Cannot update completion status.', 'error');
    } finally {
      setCompleting(false);
    }
  };

  const openCodeIssues = activeReview?.issues.filter((i) => !i.resolved).length ?? 0;
  const passedTests = workspace.testCases.filter((t) => t.lastStatus === 'passed').length;
  const logicMeta = LOGIC_STATUS_META[workspace.logicPlan.status];

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Primary IDE action bar */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-[#1E2634] bg-white dark:bg-[#11161F] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button size="sm" variant="primary" onClick={() => handleRun()} loading={running}>
            <Play className="w-3.5 h-3.5" />
            Run
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleRunTests()}
            loading={runningTests}
            disabled={workspace.testCases.length === 0}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run tests ({passedTests}/{workspace.testCases.length})
          </Button>
          <Button size="sm" variant="secondary" onClick={handleFindMistakes} loading={reviewing}>
            <ShieldAlert className="w-3.5 h-3.5" />
            Find mistakes
          </Button>
          <span className="h-4 w-px bg-slate-200 dark:bg-[#222B3B] mx-1 hidden sm:inline-block" />
          <Button
            size="sm"
            variant={showLogicRail ? 'secondary' : 'ghost'}
            onClick={() => setShowLogicRail((s) => !s)}
          >
            <GitBranch className="w-3.5 h-3.5" />
            Logic plan
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSnapshotOpen(true)} title="Save snapshot (Ctrl+S)">
            <Save className="w-3.5 h-3.5" />
            Snapshot
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setHistoryOpen(true)}>
            <History className="w-3.5 h-3.5" />
            v{workspace.pseudocodeDocument.currentVersion}
          </Button>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo"
            aria-label="Undo edit"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo"
            aria-label="Redo edit"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            title="Find & replace (Ctrl+F)"
            aria-label="Find and replace"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E]"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !wordWrap;
              setWordWrap(next);
              updatePreferences({ wordWrap: next }).catch(() => {});
            }}
            title="Toggle word wrap"
            aria-label="Toggle word wrap"
            className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#1A212E] ${
              wordWrap ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>
          <select
            aria-label="Editor font size"
            value={fontSize}
            onChange={(e) => {
              const sz = Number(e.target.value);
              setFontSize(sz);
              updatePreferences({ editorFontSize: sz }).catch(() => {});
            }}
            className="h-7 px-1.5 text-[11px] font-mono rounded border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0D1118] text-slate-700 dark:text-slate-300"
          >
            {[12, 13, 14, 15, 16, 18].map((s) => (
              <option key={s} value={s}>
                {s}px
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setReferenceOpen(true)}
            title="Executable pseudocode grammar reference"
            aria-label="Language reference"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E]"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            title="Reset editor draft"
            aria-label="Reset editor"
            className="p-1.5 rounded text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-[#1A212E]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <Button size="sm" variant="ghost" onClick={() => setCompletionOpen(true)}>
            <CheckCircle2
              className={`w-3.5 h-3.5 ${
                workspace.project.status === 'completed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : ''
              }`}
            />
            {workspace.project.status === 'completed' ? 'Completed' : 'Complete'}
          </Button>
        </div>
      </div>

      {/* Main 3-area workspace */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden"
      >
        {/* Optional side-by-side Approved Logic Plan Reference Pane (Phase 8 integration) */}
        {showLogicRail && (
          <aside className="hidden xl:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-[#1E2634] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#1E2634] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Logic plan reference
                </p>
                <p className={`text-[11px] ${logicMeta.toneClass}`}>{logicMeta.label}</p>
              </div>
              <button
                type="button"
                onClick={onOpenLogic}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Edit
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {workspace.project.problemStatement && (
                <div className="pb-2.5 border-b border-slate-100 dark:border-[#1D2533]">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Problem statement
                  </p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {workspace.project.problemStatement}
                  </p>
                </div>
              )}

              {workspace.logicSteps.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No logic steps planned yet.
                  </p>
                  <Button size="sm" variant="secondary" onClick={onOpenLogic}>
                    Build logic first
                  </Button>
                </div>
              ) : (
                workspace.logicSteps.map((step) => {
                  const mapping = stepMappings.find((m) => m.stepId === step.id);
                  return (
                    <div
                      key={step.id}
                      className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-2.5 space-y-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (mapping) jumpToLine(mapping.startLine, mapping.endLine);
                        }}
                        className="w-full text-left"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          <span className="font-mono text-slate-400 mr-1">{step.order}.</span>
                          {step.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {STEP_TYPE_LABELS[step.stepType]}
                          {step.condition ? ` · ${step.condition}` : ''}
                        </p>
                        {step.explanation && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                            {step.explanation}
                          </p>
                        )}
                      </button>
                      <div className="pt-1 border-t border-slate-200/70 dark:border-[#1E2634] flex items-center justify-between text-[11px]">
                        {mapping ? (
                          <button
                            type="button"
                            onClick={() => jumpToLine(mapping.startLine, mapping.endLine)}
                            className="font-mono tabular-nums text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Lines {mapping.startLine}
                            {mapping.endLine > mapping.startLine ? `–${mapping.endLine}` : ''}
                          </button>
                        ) : (
                          <span className="text-slate-400">Unmapped</span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMappingStepId(step.id);
                            setMapStart(mapping?.startLine ?? cursor.line);
                            setMapEnd(mapping?.endLine ?? cursor.line);
                            setMapNote(mapping?.note ?? '');
                          }}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          <Link2 className="w-3 h-3" />
                          {mapping ? 'Edit' : 'Map'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Center: Primary Pseudocode Editor */}
        <section className="flex-1 min-w-0 min-h-[280px] flex flex-col overflow-hidden">
          <PseudocodeEditor
            value={code}
            onChange={updateCode}
            fontSize={fontSize}
            wordWrap={wordWrap}
            lineMarkers={lineMarkers}
            highlightedRange={highlightedRange}
            jumpRequest={jumpRequest}
            onRunShortcut={() => void handleRun()}
            onSaveShortcut={() => void persistCode({ createSnapshot: true })}
            onCursorChange={(line, col) => setCursor({ line, col })}
            findOpen={findOpen}
            onFindOpenChange={setFindOpen}
          />
          {/* Quiet contextual editor metadata strip (real data only) */}
          <div className="h-7 px-4 border-t border-slate-200 dark:border-[#1E2634] bg-slate-50 dark:bg-[#0B0E14] flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            <div className="flex items-center gap-3">
              <span>
                Ln {cursor.line}, Col {cursor.col}
              </span>
              <span>
                {liveAnalysis.hasBlockingErrors
                  ? `${liveAnalysis.allDiagnostics.filter((d) => d.severity === 'error').length} syntax/semantic error(s)`
                  : 'Syntax valid'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline">Ctrl+Enter to run</span>
              <span>
                {saveStatus === 'saving'
                  ? 'Saving…'
                  : saveStatus === 'dirty'
                    ? 'Unsaved'
                    : saveStatus === 'error'
                      ? 'Save error'
                      : 'Saved'}
              </span>
            </div>
          </div>
        </section>

        {/* Resizable Drag Handle (desktop only) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize output panel"
          onPointerDown={() => {
            draggingRef.current = true;
            document.body.style.cursor = 'col-resize';
          }}
          className="hidden lg:block w-1 shrink-0 bg-slate-200 dark:bg-[#1E2634] hover:bg-blue-500 cursor-col-resize transition-colors"
        />

        {/* Right: Resizable Output Console / Input & Test Cases / AI Review & Hints */}
        <aside
          style={{ flexBasis: `${rightWidthPct}%` }}
          className="lg:shrink-0 h-[42vh] lg:h-auto min-h-0 flex flex-col bg-white dark:bg-[#11161F] border-t lg:border-t-0 border-slate-200 dark:border-[#1E2634] overflow-hidden"
        >
          <div className="px-3.5 py-2 border-b border-slate-200 dark:border-[#1E2634] flex items-center justify-between gap-2 shrink-0">
            <SegmentedTabs
              value={rightTab}
              onChange={setRightTab}
              options={[
                { value: 'console', label: 'Console' },
                {
                  value: 'tests',
                  label: 'Input & Tests',
                  count: workspace.testCases.length,
                },
                {
                  value: 'review',
                  label: 'Review',
                  count: openCodeIssues,
                },
              ]}
            />
            {rightTab === 'console' && lastRun && (
              <button
                type="button"
                onClick={() => setLastRun(null)}
                className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TAB 1: CONSOLE / OUTPUT */}
            {rightTab === 'console' && (
              <>
                {/* Compact inline input box right above output for fast iterative runs */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-[11px]">
                    <label
                      htmlFor="ide-stdin-quick"
                      className="font-medium text-slate-700 dark:text-slate-300"
                    >
                      Program inputs (one value per line)
                    </label>
                    {liveAnalysis.requiredInputsHint.length > 0 && (
                      <span className="font-mono text-slate-400">
                        Reads: {liveAnalysis.requiredInputsHint.map((h) => h.variable).join(', ')}
                      </span>
                    )}
                  </div>
                  <Textarea
                    id="ide-stdin-quick"
                    rows={2}
                    value={stdinText}
                    onChange={(e) => setStdinText(e.target.value)}
                    placeholder="Enter each INPUT line value here..."
                    className="font-mono text-xs py-1.5"
                  />
                </div>

                {/* Live syntax/semantic diagnostics before run */}
                {liveAnalysis.allDiagnostics.length > 0 && !lastRun && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Static diagnostics ({liveAnalysis.allDiagnostics.length})
                    </p>
                    {liveAnalysis.allDiagnostics.map((d, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => jumpToLine(d.line)}
                        className="block w-full text-left text-xs text-slate-800 dark:text-slate-200 hover:underline font-mono"
                      >
                        Line {d.line}:{d.column} · {d.message}
                      </button>
                    ))}
                  </div>
                )}

                {!lastRun ? (
                  <EmptyState
                    title="Ready to execute"
                    description="Press Run (or Ctrl+Enter) to execute your pseudocode with the deterministic AST interpreter."
                    action={
                      <Button size="sm" variant="primary" onClick={() => handleRun()} loading={running}>
                        <Play className="w-3.5 h-3.5" />
                        Run program
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {/* Execution summary line */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-slate-200 dark:border-[#1E2634]">
                      <span
                        className={`font-semibold ${
                          lastRun.status === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : lastRun.status === 'missing_input'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {lastRun.status === 'success'
                          ? 'Completed successfully'
                          : lastRun.status === 'missing_input'
                            ? 'Waiting for input'
                            : lastRun.status === 'limit_exceeded'
                              ? 'Stopped by safety limit'
                              : lastRun.status.replace('_', ' ').replace(/^\w/, (c) => c.toUpperCase())}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        {lastRun.stepCount} steps · {lastRun.loopIterations} loop iters · {lastRun.durationMs}ms
                      </span>
                    </div>

                    {/* Interactive missing-input helper */}
                    {lastRun.status === 'missing_input' && (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2">
                        <p className="text-xs text-amber-900 dark:text-amber-200">
                          Provide input for{' '}
                          <code className="font-semibold">{lastRun.missingInputVariable ?? 'INPUT'}</code>{' '}
                          (line {lastRun.missingInputLine ?? '?'}):
                        </p>
                        <div className="flex items-center gap-2">
                          <Input
                            value={quickMissingVal}
                            onChange={(e) => setQuickMissingVal(e.target.value)}
                            placeholder="Type value..."
                            className="h-8 font-mono text-xs"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                const nextIn = stdinText.trim()
                                  ? `${stdinText.trimEnd()}\n${quickMissingVal}`
                                  : quickMissingVal;
                                setStdinText(nextIn);
                                void handleRun(nextIn);
                              }
                            }}
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              const nextIn = stdinText.trim()
                                ? `${stdinText.trimEnd()}\n${quickMissingVal}`
                                : quickMissingVal;
                              setStdinText(nextIn);
                              void handleRun(nextIn);
                            }}
                          >
                            Append &amp; Run
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Execution errors */}
                    {lastRun.errors.length > 0 && lastRun.status !== 'missing_input' && (
                      <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 p-3 space-y-2">
                        {lastRun.errors.map((err, i) => (
                          <div key={i} className="space-y-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => jumpToLine(err.line)}
                              className="font-mono font-semibold text-red-700 dark:text-red-400 hover:underline"
                            >
                              Line {err.line}:{err.column} · {err.code}
                            </button>
                            <p className="text-red-800 dark:text-red-200">{err.message}</p>
                            {err.hint && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                Note: {err.hint}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Stdout output */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Output
                      </p>
                      <pre className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50 dark:bg-[#0B0E14] p-3 font-mono text-xs text-slate-900 dark:text-slate-100 overflow-x-auto min-h-[72px] whitespace-pre-wrap">
                        {lastRun.outputLines.length > 0
                          ? lastRun.outputText
                          : '(No OUTPUT produced)'}
                      </pre>
                    </div>

                    {/* Final variables snapshot */}
                    {Object.keys(lastRun.variables).length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Variables after execution
                        </p>
                        <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] divide-y divide-slate-100 dark:divide-[#1D2533] text-xs font-mono">
                          {Object.entries(lastRun.variables).map(([name, val]) => (
                            <div key={name} className="px-3 py-1.5 flex items-center justify-between gap-3">
                              <span className="text-slate-700 dark:text-slate-300">{name}</span>
                              <span className="text-slate-900 dark:text-slate-100 truncate">{val}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Recent execution history */}
                {workspace.executionResults.length > 0 && (
                  <details className="pt-2 border-t border-slate-200 dark:border-[#1E2634]">
                    <summary className="text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                      Execution history ({workspace.executionResults.length})
                    </summary>
                    <div className="mt-2 space-y-1.5 text-[11px]">
                      {workspace.executionResults.slice(0, 8).map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-[#1A2230]"
                        >
                          <span
                            className={
                              rec.status === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }
                          >
                            {rec.mode === 'test_suite' ? rec.outputText : rec.status.replace('_', ' ')}
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {rec.durationMs}ms · {formatShortDateTime(rec.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}

            {/* TAB 2: CUSTOM TEST CASES */}
            {rightTab === 'tests' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Custom test cases ({passedTests}/{workspace.testCases.length} passing)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Compares deterministic interpreter output against expected output.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={openNewTestModal}>
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={runningTests}
                      disabled={workspace.testCases.length === 0}
                      onClick={() => handleRunTests()}
                    >
                      Run all
                    </Button>
                  </div>
                </div>

                {workspace.testCases.length === 0 ? (
                  <EmptyState
                    title="No test cases yet"
                    description="Add normal, boundary, and edge-case inputs to verify your pseudocode deterministically."
                    action={
                      <Button size="sm" variant="primary" onClick={openNewTestModal}>
                        <Plus className="w-3.5 h-3.5" />
                        Add test case
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {workspace.testCases.map((tc) => (
                      <div
                        key={tc.id}
                        className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/50 dark:bg-[#0D1118] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {tc.name}
                            </p>
                            {tc.description && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {tc.description}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap ${
                              tc.lastStatus === 'passed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tc.lastStatus === 'failed'
                                  ? 'text-red-600 dark:text-red-400'
                                  : tc.lastStatus === 'error'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-400'
                            }`}
                          >
                            {tc.lastStatus === 'passed'
                              ? 'Passed'
                              : tc.lastStatus === 'failed'
                                ? 'Mismatch'
                                : tc.lastStatus === 'error'
                                  ? 'Runtime error'
                                  : 'Untested'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                          <div>
                            <p className="text-slate-400 font-sans mb-0.5">Inputs</p>
                            <pre className="p-2 rounded bg-white dark:bg-[#11161F] border border-slate-200 dark:border-[#1E2634] overflow-x-auto whitespace-pre-wrap">
                              {tc.inputs.length > 0 ? tc.inputs.join('\n') : '(none)'}
                            </pre>
                          </div>
                          <div>
                            <p className="text-slate-400 font-sans mb-0.5">Expected output</p>
                            <pre className="p-2 rounded bg-white dark:bg-[#11161F] border border-slate-200 dark:border-[#1E2634] overflow-x-auto whitespace-pre-wrap">
                              {tc.expectedOutput || '(empty)'}
                            </pre>
                          </div>
                        </div>

                        {tc.lastStatus !== 'untested' && (
                          <div className="text-[11px] font-mono">
                            <p className="text-slate-400 font-sans mb-0.5">Actual output</p>
                            <pre
                              className={`p-2 rounded border overflow-x-auto whitespace-pre-wrap ${
                                tc.lastStatus === 'passed'
                                  ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                                  : 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {tc.lastError ? tc.lastError : tc.lastActualOutput || '(empty)'}
                            </pre>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 dark:border-[#1E2634]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRunTests(tc.id)}
                              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              Run test
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStdinText(tc.inputs.join('\n'));
                                setRightTab('console');
                              }}
                              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              Load into console
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditTestModal(tc)}
                              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTestCase(tc.id)}
                              aria-label={`Delete ${tc.name}`}
                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: AI PSEUDOCODE REVIEW & INDIVIDUAL HINTS */}
            {rightTab === 'review' && (
              <div className="space-y-4">
                {workspace.pseudocodeReviews.length > 1 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Review version</span>
                    <select
                      value={activeReview?.reviewVersion ?? ''}
                      onChange={(e) => setSelectedReviewVer(Number(e.target.value))}
                      className="h-7 px-2 text-[11px] font-mono rounded border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0D1118]"
                    >
                      {workspace.pseudocodeReviews.map((r) => (
                        <option key={r.id} value={r.reviewVersion}>
                          Review v{r.reviewVersion} ({r.issues.length} issues)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {reviewError && (
                  <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                    {reviewError}
                  </div>
                )}

                {!activeReview ? (
                  <EmptyState
                    title="No pseudocode review yet"
                    description="Click Find mistakes to run deterministic syntax/semantic validation together with server-side Gemini logical review. Every issue gets its own progressive 4-level hint track."
                    action={
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={handleFindMistakes}
                        loading={reviewing}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Find mistakes
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3.5">
                    <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <span>Review v{activeReview.reviewVersion}</span>
                        <span>
                          {activeReview.deterministicErrorCount} parser/runtime · {activeReview.aiIssueCount} logical
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        {activeReview.summary}
                      </p>
                      {activeReview.strengths.length > 0 && (
                        <ul className="pt-1.5 border-t border-slate-200 dark:border-[#1E2634] space-y-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                          {activeReview.strengths.map((s, i) => (
                            <li key={i}>+ {s}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {activeReview.issues.length === 0 ? (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-xs text-emerald-800 dark:text-emerald-300">
                        No issues detected. Confirm behavior by running your full custom test suite.
                      </div>
                    ) : (
                      activeReview.issues.map((issue) => {
                        const sev = SEVERITY_META[issue.severity];
                        const unlocked = workspace.hintHistory.filter(
                          (h) => h.scope === 'pseudocode' && h.issueId === issue.id,
                        ).length;
                        return (
                          <div
                            key={issue.id}
                            className={`rounded-lg border p-3.5 space-y-2 ${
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
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {issue.source === 'deterministic' ? 'Analyzer' : 'AI review'}
                                </span>
                                {issue.line && (
                                  <>
                                    <span className="text-slate-400">·</span>
                                    <button
                                      type="button"
                                      onClick={() => jumpToLine(issue.line!)}
                                      className="font-mono text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                      Line {issue.line}
                                    </button>
                                  </>
                                )}
                              </div>
                              <span className="text-slate-400">
                                {issue.resolved
                                  ? 'Resolved'
                                  : issue.isConfirmedError
                                    ? 'Confirmed'
                                    : 'Suggestion'}
                              </span>
                            </div>

                            <p className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">
                              {issue.description}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                              {issue.whyProblem}
                            </p>

                            <div className="pt-2 border-t border-slate-100 dark:border-[#1E2634] flex items-center justify-between gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setActiveHintIssueId(issue.id)}
                              >
                                <HelpCircle className="w-3.5 h-3.5" />
                                Get hint{unlocked > 0 ? ` (${unlocked}/4)` : ''}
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
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Add / Edit Test Case Modal */}
      <Dialog
        open={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        title={editingTest ? 'Edit test case' : 'Add test case'}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTestModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="tc-form">
              {editingTest ? 'Save test' : 'Add test'}
            </Button>
          </>
        }
      >
        <form id="tc-form" onSubmit={submitTestCase} className="space-y-3.5">
          <div>
            <FieldLabel htmlFor="tc-name" label="Test name" required />
            <Input
              id="tc-name"
              value={tcName}
              onChange={(e) => setTcName(e.target.value)}
              placeholder="e.g., Negative input edge case"
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="tc-desc" label="Description" hint="Optional" />
            <Input
              id="tc-desc"
              value={tcDesc}
              onChange={(e) => setTcDesc(e.target.value)}
              placeholder="What edge case does this verify?"
            />
          </div>
          <div>
            <FieldLabel htmlFor="tc-in" label="Input values" hint="One per line" />
            <Textarea
              id="tc-in"
              rows={3}
              value={tcInputs}
              onChange={(e) => setTcInputs(e.target.value)}
              className="font-mono text-xs"
              placeholder={'3\n60\n80\n40'}
            />
          </div>
          <div>
            <FieldLabel htmlFor="tc-out" label="Expected output" required />
            <Textarea
              id="tc-out"
              rows={3}
              value={tcExpected}
              onChange={(e) => setTcExpected(e.target.value)}
              className="font-mono text-xs"
              placeholder={'60\n2'}
              required
            />
          </div>
        </form>
      </Dialog>

      {/* Step-to-Line Mapping Modal */}
      <Dialog
        open={Boolean(mappingStepId)}
        onClose={() => setMappingStepId(null)}
        title="Map logic step to pseudocode lines"
        description="Connect a structured plan step to the lines implementing it."
        maxWidth="max-w-sm"
        footer={
          <div className="w-full flex items-center justify-between">
            {mappingStepId && stepMappings.some((m) => m.stepId === mappingStepId) ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await removeStepMapping(mappingStepId);
                  setMappingStepId(null);
                }}
              >
                Remove link
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => setMappingStepId(null)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={saveStepMapping}>
                Save mapping
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="map-start" label="Start line" />
              <Input
                id="map-start"
                type="number"
                min={1}
                value={mapStart}
                onChange={(e) => setMapStart(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="map-end" label="End line" />
              <Input
                id="map-end"
                type="number"
                min={mapStart}
                value={mapEnd}
                onChange={(e) => setMapEnd(Math.max(mapStart, Number(e.target.value) || mapStart))}
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="map-note" label="Note" hint="Optional" />
            <Input
              id="map-note"
              value={mapNote}
              onChange={(e) => setMapNote(e.target.value)}
              placeholder="e.g., Validates N <= 1 before loop"
            />
          </div>
        </div>
      </Dialog>

      {/* Save Snapshot Dialog */}
      <Dialog
        open={snapshotOpen}
        onClose={() => setSnapshotOpen(false)}
        title="Save pseudocode snapshot"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSnapshotOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await persistCode({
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
        <FieldLabel htmlFor="code-snap" label="Snapshot label" hint="Optional" />
        <Input
          id="code-snap"
          value={snapshotLabel}
          onChange={(e) => setSnapshotLabel(e.target.value)}
          placeholder="e.g., Fixed boundary check for 60"
        />
      </Dialog>

      {/* Version History Dialog */}
      <Dialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Pseudocode version history"
        description="Restoring automatically backs up your current code first."
        maxWidth="max-w-lg"
      >
        <div className="divide-y divide-slate-200 dark:divide-[#1E2634]">
          {workspace.pseudocodeDocument.versions.map((ver) => (
            <div key={ver.version} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  v{ver.version} · {ver.label}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {ver.content.split('\n').length} lines · {formatShortDateTime(ver.createdAt)}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => handleRestoreVersion(ver.version)}>
                Restore
              </Button>
            </div>
          ))}
        </div>
      </Dialog>

      {/* Language Reference Dialog */}
      <Dialog
        open={referenceOpen}
        onClose={() => setReferenceOpen(false)}
        title="Executable pseudocode reference"
        description="Every keyword listed below is highlighted and deterministically executed by the AST interpreter."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="divide-y divide-slate-200 dark:divide-[#1E2634] border border-slate-200 dark:border-[#222B3B] rounded-lg">
            {LANGUAGE_REFERENCE.map((doc) => (
              <div key={doc.keyword} className="p-3 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <code className="font-semibold text-blue-600 dark:text-blue-400">
                    {doc.keyword}
                  </code>
                  <span className="text-[11px] text-slate-400">{doc.group}</span>
                </div>
                <pre className="font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#0D1118] px-2 py-1 rounded">
                  {doc.syntax}
                </pre>
                <p className="text-slate-600 dark:text-slate-400 leading-snug">{doc.description}</p>
              </div>
            ))}
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Built-in pure functions
            </p>
            <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {BUILTIN_FUNCTION_NAMES.join(' · ')}
            </p>
          </div>
        </div>
      </Dialog>

      {/* Project Completion Checklist Dialog (Phase 8) */}
      <Dialog
        open={completionOpen}
        onClose={() => setCompletionOpen(false)}
        title="Project completion checklist"
        description="A project can be marked complete only after all required learning milestones are verified."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompletionOpen(false)}>
              Close
            </Button>
            {workspace.project.status === 'completed' ? (
              <Button
                variant="secondary"
                loading={completing}
                onClick={() => handleToggleProjectComplete(true)}
              >
                Reopen project
              </Button>
            ) : (
              <Button
                variant="primary"
                loading={completing}
                disabled={!workspace.completionCheck.canComplete}
                onClick={() => handleToggleProjectComplete(false)}
              >
                Mark project complete
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-xs">
          {[
            {
              label: 'Logic plan manually approved by you',
              met: workspace.completionCheck.logicApproved,
              required: workspace.project.completionCriteria.requireApprovedLogic,
            },
            {
              label: `All custom test cases passing (${passedTests}/${workspace.testCases.length})`,
              met: workspace.completionCheck.testsPassing,
              required: workspace.project.completionCriteria.requirePassingTests,
            },
            {
              label: 'Zero unresolved critical issues',
              met: workspace.completionCheck.noOpenCriticalIssues,
              required: workspace.project.completionCriteria.requireNoOpenCriticalIssues,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#222B3B]"
            >
              <span className="text-slate-800 dark:text-slate-200">{item.label}</span>
              <span
                className={`font-semibold whitespace-nowrap ${
                  item.met
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : item.required
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400'
                }`}
              >
                {item.met ? 'Satisfied' : item.required ? 'Pending' : 'Optional'}
              </span>
            </div>
          ))}
        </div>
      </Dialog>

      {/* Reset Editor Confirmation */}
      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          updateCode(`// ${workspace.project.name}\n\nINPUT value\nOUTPUT value\n`);
          setResetConfirmOpen(false);
        }}
        title="Reset pseudocode editor?"
        message="This replaces the current editor buffer with a minimal starter template. You can still undo (Ctrl+Z) or restore any previous saved snapshot."
        confirmLabel="Reset draft"
        danger
      />

      {/* Isolated Progressive Pseudocode Hint Drawer */}
      <ProgressiveHintDrawer
        issue={
          activeHintIssue
            ? {
                id: activeHintIssue.id,
                scope: 'pseudocode',
                category: activeHintIssue.category,
                severity: activeHintIssue.severity,
                isConfirmedError: activeHintIssue.isConfirmedError,
                locationLabel: activeHintIssue.line
                  ? `Line ${activeHintIssue.line}${
                      activeHintIssue.column ? `:${activeHintIssue.column}` : ''
                    }`
                  : 'Whole program',
                summary: activeHintIssue.description,
                whyProblem: activeHintIssue.whyProblem,
                expectedOrConsequenceLabel: 'Expected behavior',
                expectedOrConsequence: activeHintIssue.expectedBehavior,
                actualOrFocusLabel: 'Actual behavior',
                actualOrFocus: activeHintIssue.actualBehavior,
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
