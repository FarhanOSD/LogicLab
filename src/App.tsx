/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Plus } from 'lucide-react';
import { Component, useCallback, useEffect, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import type { NavRoute } from './components/layout/AppShell';
import { ProjectFormDialog } from './components/projects/ProjectFormDialog';
import { Button, EmptyState, ErrorState, SkeletonRows } from './components/ui/Primitives';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { api, ApiError } from './lib/api';
import { DashboardPage } from './pages/DashboardPage';
import { LogicBuilderPage } from './pages/LogicBuilderPage';
import { ProgressPage } from './pages/ProgressPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { PseudocodeIdePage } from './pages/PseudocodeIdePage';
import { SettingsPage } from './pages/SettingsPage';
import { UserGuidePage } from './pages/UserGuidePage';
import type {
  LearningAnalytics,
  ProjectSummary,
  ProjectType,
  ProjectWorkspaceData,
} from './types/domain';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[LogicLab ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] dark:bg-[#0B0E14] p-6">
          <div className="max-w-md w-full space-y-4">
            <ErrorState
              message={this.state.message}
              onRetry={() => this.setState({ hasError: false, message: '' })}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function parseRouteFromPath(pathname: string): NavRoute {
  if (pathname.startsWith('/projects')) return 'projects';
  if (pathname.startsWith('/logic')) return 'logic';
  if (pathname.startsWith('/ide')) return 'ide';
  if (pathname.startsWith('/progress')) return 'progress';
  if (pathname.startsWith('/guide')) return 'guide';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'dashboard';
}

function pathForRoute(route: NavRoute): string {
  return route === 'dashboard' ? '/' : `/${route}`;
}

function LogicLabWorkspace() {
  const { user, logout } = useAuth();
  const { pushToast } = useToast();

  const [route, setRoute] = useState<NavRoute>(() => parseRouteFromPath(window.location.pathname));
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [analytics, setAnalytics] = useState<LearningAnalytics | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<ProjectWorkspaceData | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(null);

  // Sync browser back/forward SPA navigation
  useEffect(() => {
    const onPop = () => setRoute(parseRouteFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: NavRoute) => {
    setRoute(next);
    const targetPath = pathForRoute(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  const handleAuthExpiry = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        pushToast('Session expired. Please sign in again.', 'error');
        logout();
        return true;
      }
      return false;
    },
    [logout, pushToast],
  );

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setListLoading(true);
    setListError(null);
    try {
      const [projRes, progRes] = await Promise.all([api.projects.list(), api.progress.get()]);
      setProjects(projRes.projects);
      setAnalytics(progRes);
      setActiveProjectId((curr) => {
        if (curr && projRes.projects.some((p) => p.id === curr)) return curr;
        const firstActive = projRes.projects.find((p) => p.status !== 'archived');
        return firstActive?.id ?? projRes.projects[0]?.id ?? null;
      });
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setListError(err instanceof ApiError ? err.message : 'Unable to load workspace data.');
      }
    } finally {
      setListLoading(false);
    }
  }, [handleAuthExpiry, user]);

  const loadWorkspace = useCallback(
    async (projectId: string) => {
      if (!user) return;
      setWorkspaceLoading(true);
      setWorkspaceError(null);
      try {
        const data = await api.projects.getWorkspace(projectId);
        setWorkspace(data);
      } catch (err) {
        if (!handleAuthExpiry(err)) {
          setWorkspaceError(err instanceof ApiError ? err.message : 'Unable to load project.');
        }
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [handleAuthExpiry, user],
  );

  useEffect(() => {
    if (user) {
      void loadOverview();
    } else {
      setProjects([]);
      setAnalytics(null);
      setActiveProjectId(null);
      setWorkspace(null);
    }
  }, [user, loadOverview]);

  useEffect(() => {
    if (user && activeProjectId && (!workspace || workspace.project.id !== activeProjectId)) {
      void loadWorkspace(activeProjectId);
    }
  }, [user, activeProjectId, workspace, loadWorkspace]);

  // Refresh overview metrics when navigating to dashboard/projects/progress
  useEffect(() => {
    if (user && (route === 'dashboard' || route === 'projects' || route === 'progress')) {
      void loadOverview();
    }
  }, [route, user, loadOverview]);

  if (!user) {
    return <AuthScreen />;
  }

  const handleOpenProjectIn = (project: ProjectSummary, target: 'logic' | 'ide') => {
    setActiveProjectId(project.id);
    navigate(target);
    if (!workspace || workspace.project.id !== project.id) {
      void loadWorkspace(project.id);
    }
  };

  const handleProjectFormSubmit = async (values: {
    name: string;
    description: string;
    problemStatement: string;
    type: ProjectType;
  }) => {
    if (editingProject) {
      await api.projects.update(editingProject.id, values);
      pushToast(`Updated "${values.name}".`, 'success');
      await loadOverview();
      if (workspace?.project.id === editingProject.id) {
        await loadWorkspace(editingProject.id);
      }
    } else {
      const created = await api.projects.create(values);
      pushToast(`Created "${values.name}".`, 'success');
      setProjects((prev) => [created.project, ...prev]);
      setActiveProjectId(created.project.id);
      setWorkspace(created.workspace);
      navigate('logic');
      void loadOverview();
    }
  };

  const handleToggleArchive = async (project: ProjectSummary) => {
    const nextStatus = project.status === 'archived' ? 'active' : 'archived';
    try {
      await api.projects.update(project.id, { status: nextStatus });
      pushToast(
        nextStatus === 'archived'
          ? `Archived "${project.name}".`
          : `Restored "${project.name}".`,
        'info',
      );
      await loadOverview();
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to update project.', 'error');
    }
  };

  const handleDeleteProject = async (project: ProjectSummary) => {
    try {
      await api.projects.remove(project.id);
      pushToast(`Deleted "${project.name}".`, 'info');
      if (activeProjectId === project.id) {
        setActiveProjectId(null);
        setWorkspace(null);
      }
      await loadOverview();
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Unable to delete project.', 'error');
    }
  };

  const activeProjectName =
    workspace?.project.name ?? projects.find((p) => p.id === activeProjectId)?.name ?? null;

  const breadcrumbs =
    route === 'dashboard'
      ? ['LogicLab', 'Dashboard']
      : route === 'projects'
        ? ['LogicLab', 'My Projects']
        : route === 'logic'
          ? ['Projects', activeProjectName ?? 'Select Project', 'Logic Builder']
          : route === 'ide'
            ? ['Projects', activeProjectName ?? 'Select Project', 'Pseudocode IDE']
            : route === 'progress'
              ? ['LogicLab', 'Progress']
              : route === 'guide'
                ? ['LogicLab', 'User Guide']
                : ['LogicLab', 'Settings'];

  const isFullBleed = route === 'logic' || route === 'ide';

  const topAction =
    route === 'dashboard' || route === 'projects' ? (
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          setEditingProject(null);
          setProjectFormOpen(true);
        }}
      >
        <Plus className="w-3.5 h-3.5" />
        New project
      </Button>
    ) : undefined;

  const renderProjectRequired = (area: string) => {
    if (workspaceLoading) {
      return (
        <div className="p-6 max-w-4xl mx-auto w-full">
          <SkeletonRows rows={5} />
        </div>
      );
    }
    if (workspaceError && activeProjectId) {
      return (
        <div className="p-6 max-w-2xl mx-auto w-full">
          <ErrorState message={workspaceError} onRetry={() => loadWorkspace(activeProjectId)} />
        </div>
      );
    }
    return (
      <div className="p-8 max-w-lg mx-auto w-full">
        <EmptyState
          title={`Select or create a project to open ${area}`}
          description="Every logic plan and pseudocode document lives inside a project workspace so revisions, test cases, and hints stay organized."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingProject(null);
                setProjectFormOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Create project
            </Button>
          }
        />
      </div>
    );
  };

  return (
    <AppShell
      route={route}
      onNavigate={navigate}
      projects={projects}
      activeProjectId={activeProjectId}
      onSelectProject={(id) => {
        setActiveProjectId(id);
        void loadWorkspace(id);
      }}
      breadcrumbs={breadcrumbs}
      topAction={topAction}
      fullBleed={isFullBleed}
    >
      {route === 'dashboard' && (
        <DashboardPage
          analytics={analytics}
          loading={listLoading}
          error={listError}
          onRetry={loadOverview}
          onCreateProject={() => {
            setEditingProject(null);
            setProjectFormOpen(true);
          }}
          onOpenLogic={(p) => handleOpenProjectIn(p, 'logic')}
          onOpenIde={(p) => handleOpenProjectIn(p, 'ide')}
          onViewAllProjects={() => navigate('projects')}
          onViewProgress={() => navigate('progress')}
        />
      )}

      {route === 'projects' && (
        <ProjectsPage
          projects={projects}
          loading={listLoading}
          onCreateProject={() => {
            setEditingProject(null);
            setProjectFormOpen(true);
          }}
          onEditProject={(p) => {
            setEditingProject(p);
            setProjectFormOpen(true);
          }}
          onToggleArchive={handleToggleArchive}
          onDeleteProject={handleDeleteProject}
          onOpenLogic={(p) => handleOpenProjectIn(p, 'logic')}
          onOpenIde={(p) => handleOpenProjectIn(p, 'ide')}
        />
      )}

      {route === 'logic' &&
        (workspace && !workspaceLoading ? (
          <LogicBuilderPage
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onOpenIde={() => navigate('ide')}
          />
        ) : (
          renderProjectRequired('Logic Builder')
        ))}

      {route === 'ide' &&
        (workspace && !workspaceLoading ? (
          <PseudocodeIdePage
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onOpenLogic={() => navigate('logic')}
          />
        ) : (
          renderProjectRequired('Pseudocode IDE')
        ))}

      {route === 'progress' && (
        <ProgressPage
          analytics={analytics}
          loading={listLoading}
          error={listError}
          onRetry={loadOverview}
        />
      )}

      {route === 'guide' && (
        <UserGuidePage
          onCreateProject={() => {
            setEditingProject(null);
            setProjectFormOpen(true);
          }}
          onOpenLogic={() => navigate('logic')}
          onOpenIde={() => navigate('ide')}
        />
      )}

      {route === 'settings' && <SettingsPage />}

      <ProjectFormDialog
        open={projectFormOpen}
        onClose={() => {
          setProjectFormOpen(false);
          setEditingProject(null);
        }}
        editingProject={editingProject}
        onSubmit={handleProjectFormSubmit}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <LogicLabWorkspace />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
