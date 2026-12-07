import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Code2,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { ProjectSummary } from '../../types/domain';

export type NavRoute =
  | 'dashboard'
  | 'projects'
  | 'logic'
  | 'ide'
  | 'progress'
  | 'guide'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'logic', label: 'Logic Builder', icon: GitBranch },
  { id: 'ide', label: 'Pseudocode IDE', icon: Code2 },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'guide', label: 'User Guide', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function LogicLabMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="7.5" height="7.5" rx="1.75" stroke="currentColor" strokeWidth="1.9" />
      <rect x="14" y="14" width="7.5" height="7.5" rx="1.75" fill="currentColor" />
      <path d="M10 6.25H16.5C17.19 6.25 17.75 6.81 17.75 7.5V14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M6.25 10V16.5C6.25 17.19 6.81 17.75 7.5 17.75H14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeOpacity="0.45" />
    </svg>
  );
}

interface AppShellProps {
  route: NavRoute;
  onNavigate: (route: NavRoute) => void;
  projects: ProjectSummary[];
  activeProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  breadcrumbs: string[];
  topAction?: ReactNode;
  fullBleed?: boolean;
  children: ReactNode;
}

export function AppShell({
  route,
  onNavigate,
  projects,
  activeProjectId,
  onSelectProject,
  breadcrumbs,
  topAction,
  fullBleed = false,
  children,
}: AppShellProps) {
  const { user, logout, updatePreferences } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleProjects = projects.filter((p) => p.status !== 'archived');

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    toggleTheme();
    updatePreferences({ theme: next }).catch(() => {
      // Theme remains updated locally if background sync fails
    });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand mark — single clean line */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-[#1E2634] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 font-display font-bold text-base tracking-tight whitespace-nowrap shrink-0"
        >
          <LogicLabMark className="w-5 h-5 text-blue-600 dark:text-blue-500" />
          <span>LogicLab</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1A212E]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active project selector */}
      <div className="px-3 py-3 border-b border-slate-200 dark:border-[#1E2634]">
        <label
          htmlFor="sidebar-project-select"
          className="block px-1.5 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          Active project
        </label>
        <select
          id="sidebar-project-select"
          value={activeProjectId ?? ''}
          onChange={(e) => {
            if (e.target.value) onSelectProject(e.target.value);
          }}
          className="w-full h-8 px-2.5 rounded-md border border-slate-200 dark:border-[#263042] bg-slate-50 dark:bg-[#0D1118] text-xs font-medium text-slate-800 dark:text-slate-200 truncate focus:outline-none focus:border-blue-500"
        >
          {visibleProjects.length === 0 ? (
            <option value="">No active projects</option>
          ) : (
            visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 h-9 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                active
                  ? 'bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#171E2B] hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Account & theme footer */}
      <div className="p-3 border-t border-slate-200 dark:border-[#1E2634] space-y-2 shrink-0">
        <div className="flex items-center justify-between px-1.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {user?.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user?.isGuest ? 'Guest session' : user?.email}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label="Toggle color theme"
              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-[#1A212E] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen h-screen flex bg-[#F6F7F9] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white dark:bg-[#11161F] border-r border-slate-200 dark:border-[#1E2634]">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-black/50"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-64 bg-white dark:bg-[#11161F] border-r border-slate-200 dark:border-[#1E2634] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Clean single-row top bar: breadcrumbs left, single primary action right */}
        <header className="h-14 px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1E2634] bg-white dark:bg-[#11161F] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A212E]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                    {idx > 0 && (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                    )}
                    <span
                      className={`truncate ${
                        isLast
                          ? 'font-medium text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {crumb}
                    </span>
                  </span>
                );
              })}
            </nav>
          </div>
          {topAction && <div className="shrink-0 flex items-center gap-2">{topAction}</div>}
        </header>

        <main
          className={`flex-1 min-h-0 ${
            fullBleed ? 'overflow-hidden flex flex-col' : 'overflow-y-auto px-4 lg:px-8 py-6'
          }`}
        >
          {fullBleed ? children : <div className="max-w-6xl mx-auto w-full">{children}</div>}
        </main>
      </div>
    </div>
  );
}
