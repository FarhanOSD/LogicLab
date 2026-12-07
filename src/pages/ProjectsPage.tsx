import {
  Archive,
  ArchiveRestore,
  Code2,
  GitBranch,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  LOGIC_STATUS_META,
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
  formatRelativeDate,
} from '../lib/format';
import type { ProjectStatus, ProjectSummary, ProjectType } from '../types/domain';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  SegmentedTabs,
  Select,
  SkeletonRows,
} from '../components/ui/Primitives';

interface ProjectsPageProps {
  projects: ProjectSummary[];
  loading: boolean;
  onCreateProject: () => void;
  onEditProject: (project: ProjectSummary) => void;
  onToggleArchive: (project: ProjectSummary) => Promise<void>;
  onDeleteProject: (project: ProjectSummary) => Promise<void>;
  onOpenLogic: (project: ProjectSummary) => void;
  onOpenIde: (project: ProjectSummary) => void;
}

export function ProjectsPage({
  projects,
  loading,
  onCreateProject,
  onEditProject,
  onToggleArchive,
  onDeleteProject,
  onOpenLogic,
  onOpenIde,
}: ProjectsPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ProjectType>('all');
  const [sortBy, setSortBy] = useState<'updated_desc' | 'name_asc' | 'created_desc' | 'progress_desc'>(
    'updated_desc',
  );
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const counts = useMemo(
    () => ({
      all: projects.length,
      active: projects.filter((p) => p.status === 'active').length,
      completed: projects.filter((p) => p.status === 'completed').length,
      archived: projects.filter((p) => p.status === 'archived').length,
    }),
    [projects],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.problemStatement}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'created_desc') return b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'progress_desc') return b.progressPercent - a.progressPercent;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [projects, search, statusFilter, typeFilter, sortBy]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteProject(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            My projects
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Each project keeps an isolated logic plan, version history, pseudocode document, test cases, and reviews.
          </p>
        </div>
        <Button variant="primary" onClick={onCreateProject}>
          <Plus className="w-4 h-4" />
          New project
        </Button>
      </div>

      {/* Filter & search controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <SegmentedTabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All', count: counts.all },
            { value: 'active', label: 'Active', count: counts.active },
            { value: 'completed', label: 'Completed', count: counts.completed },
            { value: 'archived', label: 'Archived', count: counts.archived },
          ]}
          className="overflow-x-auto max-w-full"
        />

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              aria-label="Search projects"
              className="pl-8"
            />
          </div>
          <Select
            aria-label="Filter by category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | ProjectType)}
            className="w-auto min-w-[140px]"
          >
            <option value="all">All categories</option>
            {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((key) => (
              <option key={key} value={key}>
                {PROJECT_TYPE_LABELS[key]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Sort projects"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as 'updated_desc' | 'name_asc' | 'created_desc' | 'progress_desc',
              )
            }
            className="w-auto min-w-[150px]"
          >
            <option value="updated_desc">Last updated</option>
            <option value="created_desc">Newest created</option>
            <option value="progress_desc">Highest progress</option>
            <option value="name_asc">Name A–Z</option>
          </Select>
        </div>
      </div>

      {/* High-density projects table */}
      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={projects.length === 0 ? 'Create your first project' : 'No matching projects'}
          description={
            projects.length === 0
              ? 'Start with a problem statement, build structured logic steps, and run pseudocode.'
              : 'Try adjusting your search text or status filters.'
          }
          action={
            projects.length === 0 ? (
              <Button variant="primary" size="sm" onClick={onCreateProject}>
                <Plus className="w-3.5 h-3.5" />
                New project
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setTypeFilter('all');
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2634] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-3">Logic plan</th>
                <th className="py-3 px-3 text-right">Tests</th>
                <th className="py-3 px-3 text-right">Open issues</th>
                <th className="py-3 px-3 text-right">Progress</th>
                <th className="py-3 px-3 text-right">Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              {filtered.map((p) => {
                const logicMeta = LOGIC_STATUS_META[p.logicStatus];
                const totalOpen = p.openLogicIssues + p.openCodeIssues;
                return (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-[#151C28] transition-colors"
                  >
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {PROJECT_TYPE_LABELS[p.type]} · {PROJECT_STATUS_LABELS[p.status]}
                        {p.description ? ` · ${p.description}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className={logicMeta.toneClass}>{logicMeta.label}</span>
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5 font-mono tabular-nums">
                        ({p.stepCount})
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {p.testsPassedCount}/{p.testCount}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          totalOpen > 0
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {totalOpen}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {p.progressPercent}%
                    </td>
                    <td className="py-3.5 px-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeDate(p.updatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onOpenLogic(p)}
                          title="Open Logic Builder"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          Logic
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onOpenIde(p)}
                          title="Open Pseudocode IDE"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          IDE
                        </Button>
                        <button
                          type="button"
                          onClick={() => onEditProject(p)}
                          title="Edit project"
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E2634]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleArchive(p)}
                          title={p.status === 'archived' ? 'Restore project' : 'Archive project'}
                          aria-label={
                            p.status === 'archived' ? `Restore ${p.name}` : `Archive ${p.name}`
                          }
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E2634]"
                        >
                          {p.status === 'archived' ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          title="Delete project"
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        danger
        title="Delete project permanently?"
        message={`This will delete "${deleteTarget?.name ?? ''}" along with its logic plan, version snapshots, pseudocode, test cases, execution history, and hint records. This cannot be undone.`}
        confirmLabel="Delete project"
      />
    </div>
  );
}
