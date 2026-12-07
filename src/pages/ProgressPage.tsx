import { formatShortDateTime } from '../lib/format';
import type { LearningAnalytics } from '../types/domain';
import { EmptyState, ErrorState, SkeletonRows } from '../components/ui/Primitives';

interface ProgressPageProps {
  analytics: LearningAnalytics | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ProgressPage({ analytics, loading, error, onRetry }: ProgressPageProps) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading || !analytics) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Learning progress</h1>
        <SkeletonRows rows={6} />
      </div>
    );
  }

  const { totals, dailyActivity, hintsByLevel, issuesByCategory, recentEvents } = analytics;
  const maxDayCount = Math.max(1, ...dailyActivity.map((d) => d.count));
  const maxHintTotal = Math.max(1, ...hintsByLevel.map((h) => h.logicCount + h.codeCount));
  const testPassRate =
    totals.testsTotal > 0 ? Math.round((totals.testsPassed / totals.testsTotal) * 100) : 0;
  const resolveRate =
    totals.issuesDetected > 0
      ? Math.round((totals.issuesResolved / totals.issuesDetected) * 100)
      : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Learning progress
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Real counts across your logic plans, deterministic runs, test cases, resolved issues, and progressive hint usage.
        </p>
      </div>

      {/* 4-column summary KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#222B3B] rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F]">
        {[
          {
            label: 'Plans reviewed / approved',
            value: `${totals.plansReviewed} / ${totals.plansApproved}`,
            sub: `${totals.projectsCompleted} completed projects`,
          },
          {
            label: 'Interpreter executions',
            value: String(totals.programsExecuted),
            sub: 'Deterministic AST runs',
          },
          {
            label: 'Tests passing',
            value: totals.testsTotal > 0 ? `${testPassRate}%` : '—',
            sub: `${totals.testsPassed} of ${totals.testsTotal} cases`,
          },
          {
            label: 'Issues resolved',
            value: totals.issuesDetected > 0 ? `${resolveRate}%` : '—',
            sub: `${totals.issuesResolved} of ${totals.issuesDetected} · ${totals.hintsViewed} hints`,
          },
        ].map((item) => (
          <div key={item.label} className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-1.5">
              {item.value}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              {item.sub}
            </p>
          </div>
        ))}
      </section>

      {/* 2-column SVG charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* 7-day learning activity bar chart */}
        <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              7-day learning activity
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {dailyActivity.reduce((a, b) => a + b.count, 0)} events
            </span>
          </div>

          <div className="h-44 flex items-end justify-between gap-3 pt-4">
            {dailyActivity.map((d) => {
              const heightPct = d.count === 0 ? 4 : Math.max(12, Math.round((d.count / maxDayCount) * 100));
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {d.count}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-colors ${
                        d.count > 0
                          ? 'bg-blue-600 dark:bg-blue-500'
                          : 'bg-slate-200 dark:bg-[#1E2634]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{d.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Progressive Hint Depth Breakdown (Logic vs Pseudocode separated) */}
        <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Progressive hints unlocked by level
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Logic vs Pseudocode
            </span>
          </div>

          <div className="space-y-3.5 pt-1">
            {hintsByLevel.map((row) => {
              const total = row.logicCount + row.codeCount;
              const logicPct = Math.round((row.logicCount / maxHintTotal) * 100);
              const codePct = Math.round((row.codeCount / maxHintTotal) * 100);
              return (
                <div key={row.level} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {row.logicCount} logic · {row.codeCount} code ({total})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1A2230] overflow-hidden flex">
                    {row.logicCount > 0 && (
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${Math.max(4, logicPct)}%` }}
                      />
                    )}
                    {row.codeCount > 0 && (
                      <div
                        className="h-full bg-blue-500"
                        style={{ width: `${Math.max(4, codePct)}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2">
              Resolving issues at Level 1 or Level 2 indicates stronger independent debugging.
            </p>
          </div>
        </section>
      </div>

      {/* Issue categories + Full chronological activity log */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Issues by category
          </h2>
          {issuesByCategory.length === 0 ? (
            <EmptyState
              title="No issues logged yet"
              description="Run Review logic or Find mistakes inside any project to track recurring categories."
            />
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634]">
              {issuesByCategory.map((item) => (
                <div key={item.category} className="px-4 py-3 flex items-center justify-between text-xs">
                  <span className="text-slate-800 dark:text-slate-200 font-medium">
                    {item.category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.resolved}/{item.count} resolved
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Activity &amp; revision log
          </h2>
          {recentEvents.length === 0 ? (
            <EmptyState
              title="No activity recorded"
              description="Snapshots, reviews, approvals, executions, and unlocked hints appear here."
            />
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E2634] text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Event</th>
                    <th className="py-2.5 px-3 font-medium">Project</th>
                    <th className="py-2.5 px-4 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1B2230]">
                  {recentEvents.map((evt) => (
                    <tr key={evt.id}>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                        {evt.detail}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {evt.projectName}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {formatShortDateTime(evt.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
