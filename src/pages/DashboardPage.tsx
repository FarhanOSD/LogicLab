import { ArrowRight, Code2, GitBranch, Plus } from 'lucide-react';
import {
  LOGIC_STATUS_META,
  PROJECT_TYPE_LABELS,
  formatRelativeDate,
} from '../lib/format';
import type { LearningAnalytics, ProjectSummary } from '../types/domain';
import { Button, EmptyState, ErrorState, SkeletonRows } from '../components/ui/Primitives';

interface DashboardPageProps {
  analytics: LearningAnalytics | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreateProject: () => void;
  onOpenLogic: (project: ProjectSummary) => void;
  onOpenIde: (project: ProjectSummary) => void;
  onViewAllProjects: () => void;
  onViewProgress: () => void;
}

export function DashboardPage({
  analytics,
  loading,
  error,
  onRetry,
  onCreateProject,
  onOpenLogic,
  onOpenIde,
  onViewAllProjects,
  onViewProgress,
}: DashboardPageProps) {
  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  const totals = analytics?.totals;
  const recentProjects = analytics?.recentProjects ?? [];
  const recentEvents = analytics?.recentEvents ?? [];
  const testPassRate =
    totals && totals.testsTotal > 0
      ? Math.round((totals.testsPassed / totals.testsTotal) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Workspace overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Plan structured reasoning first, then verify deterministic pseudocode with test cases.
          </p>
        </div>
        <Button variant="primary" onClick={onCreateProject}>
          <Plus className="w-4 h-4" />
          New project
        </Button>
      </div>

      {/* 4-column KPI strip (flat hairline divider bar, tabular figures) */}
      <section
        aria-label="Key project metrics"
        className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-slate-200 dark:divide-[#222B3B] rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F]"
      >
        {[
          {
            label: 'Total projects',
            value: totals ? String(totals.projectsTotal) : '—',
            sub: totals ? `${totals.projectsArchived} archived` : '',
          },
          {
            label: 'Active projects',
            value: totals ? String(totals.projectsActive) : '—',
            sub: totals ? `${totals.plansApproved} plans approved` : '',
          },
          {
            label: 'Completed',
            value: totals ? String(totals.projectsCompleted) : '—',
            sub: totals ? `${totals.programsExecuted} interpreter runs` : '',
          },
          {
            label: 'Pending reviews',
            value: totals ? String(totals.pendingReviews) : '—',
            sub: totals ? `${totals.issuesResolved}/${totals.issuesDetected} issues resolved` : '',
          },
        ].map((metric) => (
          <div key={metric.label} className="px-5 py-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{metric.label}</p>
            <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-1.5">
              {metric.value}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              {metric.sub || '\u00A0'}
            </p>
          </div>
        ))}
      </section>

      {/* Main 2-column content: Recently opened projects + Activity / Progress */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recently opened projects
            </h2>
            <button
              type="button"
              onClick={onViewAllProjects}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View all projects
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <SkeletonRows rows={4} />
          ) : recentProjects.length === 0 ? (
            <EmptyState
              title="No active projects yet"
              description="Create your first problem-solving project to design a logic plan and execute pseudocode."
              action={
                <Button variant="primary" size="sm" onClick={onCreateProject}>
                  <Plus className="w-3.5 h-3.5" />
                  Create project
                </Button>
              }
            />
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634] overflow-hidden">
              {recentProjects.map((project) => {
                const logicMeta = LOGIC_STATUS_META[project.logicStatus];
                return (
                  <div
                    key={project.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-[#151C28] transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {project.name}
                        </h3>
                        {project.status === 'completed' && (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                            Completed
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {project.description || project.problemStatement || 'No description added.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                        <span>{PROJECT_TYPE_LABELS[project.type]}</span>
                        <span aria-hidden="true">·</span>
                        <span className={logicMeta.toneClass}>{logicMeta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{project.stepCount} steps</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {project.testsPassedCount}/{project.testCount} tests
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(project.lastOpenedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="hidden md:flex flex-col items-end mr-2 w-20">
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {project.progressPercent}%
                        </span>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#1E2634] mt-1 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                            style={{ width: `${project.progressPercent}%` }}
                          />
                        </div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => onOpenLogic(project)}>
                        <GitBranch className="w-3.5 h-3.5" />
                        Logic
                      </Button>
                      <Button size="sm" variant="primary" onClick={() => onOpenIde(project)}>
                        <Code2 className="w-3.5 h-3.5" />
                        IDE
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right rail: Learning snapshot + recent activity */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Learning progress
              </h2>
              <button
                type="button"
                onClick={onViewProgress}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Details
              </button>
            </div>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1B2230]">
                <dt className="text-slate-500 dark:text-slate-400">Logic plans reviewed</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {totals?.plansReviewed ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1B2230]">
                <dt className="text-slate-500 dark:text-slate-400">Test pass rate</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {totals && totals.testsTotal > 0 ? `${testPassRate}%` : 'Untested'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1B2230]">
                <dt className="text-slate-500 dark:text-slate-400">Progressive hints unlocked</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {totals?.hintsViewed ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-slate-500 dark:text-slate-400">Issues resolved</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {totals ? `${totals.issuesResolved} / ${totals.issuesDetected}` : '0 / 0'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent activity
            </h2>
            {loading ? (
              <SkeletonRows rows={3} />
            ) : recentEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No activity recorded yet. Open a project to start building.
              </p>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-100 dark:divide-[#1B2230]">
                {recentEvents.slice(0, 7).map((evt) => (
                  <div key={evt.id} className="px-4 py-3 space-y-0.5">
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-snug">
                      {evt.detail}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {evt.projectName} · {formatRelativeDate(evt.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
