import { CheckCircle2, HelpCircle, Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import { SEVERITY_META } from '../../lib/format';
import type { HintHistoryEntry, HintLevel, HintScope, IssueSeverity } from '../../types/domain';
import { Button, Dialog } from '../ui/Primitives';

interface IssueDetailPayload {
  id: string;
  scope: HintScope;
  category: string;
  severity: IssueSeverity;
  isConfirmedError: boolean;
  locationLabel: string;
  summary: string;
  whyProblem: string;
  expectedOrConsequenceLabel: string;
  expectedOrConsequence: string;
  actualOrFocusLabel: string;
  actualOrFocus: string;
  resolved: boolean;
}

const LEVEL_NAMES: Record<HintScope, Record<HintLevel, { short: string; desc: string }>> = {
  pseudocode: {
    1: { short: 'Hint 1 · Direction', desc: 'Gentle conceptual direction' },
    2: { short: 'Hint 2 · Guidance', desc: 'More specific guidance' },
    3: { short: 'Hint 3 · Concept', desc: 'Underlying concept explanation' },
    4: { short: 'Hint 4 · Strong Guide', desc: 'Guided correction without auto-editing code' },
  },
  logic: {
    1: { short: 'Hint 1 · Question', desc: 'Ask a guiding question' },
    2: { short: 'Hint 2 · Concept', desc: 'Explain the relevant concept' },
    3: { short: 'Hint 3 · Reasoning', desc: 'Point to missing or flawed reasoning' },
    4: { short: 'Hint 4 · Blueprint', desc: 'Detailed conceptual explanation' },
  },
};

export function ProgressiveHintDrawer({
  issue,
  hints,
  onClose,
  onUnlockHint,
  onToggleResolved,
}: {
  issue: IssueDetailPayload | null;
  hints: HintHistoryEntry[];
  onClose: () => void;
  onUnlockHint: (issueId: string, level: HintLevel) => Promise<void>;
  onToggleResolved: (issueId: string, resolved: boolean) => Promise<void>;
}) {
  const [loadingLevel, setLoadingLevel] = useState<HintLevel | null>(null);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!issue) return null;

  const sev = SEVERITY_META[issue.severity];
  const unlockedLevels = new Set(hints.map((h) => h.level));
  const highestUnlocked = hints.reduce((m, h) => Math.max(m, h.level), 0);
  const nextLevel = highestUnlocked < 4 ? ((highestUnlocked + 1) as HintLevel) : null;
  const labels = LEVEL_NAMES[issue.scope];

  const handleRequest = async (level: HintLevel) => {
    setError(null);
    setLoadingLevel(level);
    try {
      await onUnlockHint(issue.id, level);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate hint.');
    } finally {
      setLoadingLevel(null);
    }
  };

  const handleResolve = async () => {
    setResolving(true);
    try {
      await onToggleResolved(issue.id, !issue.resolved);
    } finally {
      setResolving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(issue)}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title={`${issue.scope === 'logic' ? 'Logic' : 'Pseudocode'} issue & progressive hints`}
      description={`Issue ID: ${issue.id} · ${issue.locationLabel}`}
      maxWidth="max-w-2xl"
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <Button
            variant={issue.resolved ? 'secondary' : 'primary'}
            size="sm"
            loading={resolving}
            onClick={handleResolve}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {issue.resolved ? 'Reopen issue' : 'Mark resolved'}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Issue metadata & explanation */}
        <div className="rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className={sev.toneClass}>{sev.label}</span>
            <span className="text-slate-400">·</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">{issue.category}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              {issue.isConfirmedError ? 'Confirmed error' : 'Possible improvement'}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {issue.locationLabel}
            </span>
          </div>

          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
            {issue.summary}
          </p>

          <dl className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#1E2634] text-xs">
            <div className="sm:col-span-2">
              <dt className="text-slate-500 dark:text-slate-400 font-medium">Why this matters</dt>
              <dd className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                {issue.whyProblem}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400 font-medium">
                {issue.expectedOrConsequenceLabel}
              </dt>
              <dd className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                {issue.expectedOrConsequence}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400 font-medium">
                {issue.actualOrFocusLabel}
              </dt>
              <dd className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                {issue.actualOrFocus}
              </dd>
            </div>
          </dl>
        </div>

        {/* Progressive hint controls */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Progressive hints ({hints.length}/4 unlocked)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hints unlock one level at a time so you can solve the issue independently. Your work is never overwritten.
              </p>
            </div>
            {nextLevel && (
              <Button
                variant="primary"
                size="sm"
                loading={loadingLevel === nextLevel}
                onClick={() => handleRequest(nextLevel)}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Unlock Hint {nextLevel}
              </Button>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="space-y-2.5">
            {([1, 2, 3, 4] as HintLevel[]).map((level) => {
              const entry = hints.find((h) => h.level === level);
              const isUnlocked = unlockedLevels.has(level);
              const canUnlockNow = level === nextLevel;
              const info = labels[level];

              return (
                <div
                  key={level}
                  className={`rounded-lg border px-4 py-3 transition-colors ${
                    isUnlocked
                      ? 'border-blue-500/35 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      {isUnlocked ? (
                        <Unlock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {info.short}
                      </span>
                      <span className="text-slate-400 hidden sm:inline">·</span>
                      <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                        {info.desc}
                      </span>
                    </div>
                    {!isUnlocked && canUnlockNow && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={loadingLevel === level}
                        onClick={() => handleRequest(level)}
                      >
                        Reveal
                      </Button>
                    )}
                    {!isUnlocked && !canUnlockNow && (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        Unlock Level {level - 1} first
                      </span>
                    )}
                  </div>

                  {entry && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-[#222B3B] space-y-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {entry.title}
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {entry.content}
                      </p>
                      <p className="text-xs italic text-slate-600 dark:text-slate-400">
                        Check yourself: {entry.guidingQuestion}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
