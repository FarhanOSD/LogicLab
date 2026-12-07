import type { ExecutionOutput, TestSuiteRunResult } from '../interpreter/index';
import type {
  ExecutionResultRecord,
  HintHistoryEntry,
  HintLevel,
  LearningAnalytics,
  LogicReview,
  LogicStep,
  ProjectSummary,
  ProjectType,
  ProjectWorkspaceData,
  PseudocodeDocument,
  PseudocodeReview,
  StepCodeMapping,
  TestCase,
  User,
  UserPreferences,
} from '../types/domain';

/**
 * In-memory Bearer token store (intentionally never written to localStorage/sessionStorage).
 */
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  readonly status: number;
  readonly payload?: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError('Unable to reach LogicLab server. Check your connection and try again.', 0);
  }

  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) ?? `Request failed (${res.status}).`;
    throw new ApiError(msg, res.status, data);
  }

  return data as T;
}

export const api = {
  auth: {
    register: (body: { name: string; email: string; password: string }) =>
      request<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    login: (body: { email: string; password: string }) =>
      request<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    guest: () =>
      request<{ token: string; user: User }>('/api/auth/guest', { method: 'POST' }),
    me: () => request<{ user: User }>('/api/auth/me'),
    updatePreferences: (patch: Partial<UserPreferences> & { name?: string }) =>
      request<{ user: User }>('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
  },

  projects: {
    list: (params?: { search?: string; status?: string; type?: string; sort?: string }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.status && params.status !== 'all') qs.set('status', params.status);
      if (params?.type && params.type !== 'all') qs.set('type', params.type);
      if (params?.sort) qs.set('sort', params.sort);
      const q = qs.toString();
      return request<{ projects: ProjectSummary[] }>(`/api/projects${q ? `?${q}` : ''}`);
    },
    create: (body: { name: string; description: string; problemStatement: string; type: ProjectType }) =>
      request<{ project: ProjectSummary; workspace: ProjectWorkspaceData }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    getWorkspace: (id: string) =>
      request<ProjectWorkspaceData>(`/api/projects/${encodeURIComponent(id)}`),
    update: (
      id: string,
      patch: Partial<{
        name: string;
        description: string;
        problemStatement: string;
        type: ProjectType;
        status: 'active' | 'archived';
        completionCriteria: {
          requireApprovedLogic: boolean;
          requirePassingTests: boolean;
          requireNoOpenCriticalIssues: boolean;
        };
      }>,
    ) =>
      request<{ project: ProjectSummary }>(`/api/projects/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    remove: (id: string) =>
      request<{ deleted: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    complete: (id: string, reopen = false) =>
      request<ProjectWorkspaceData>(`/api/projects/${encodeURIComponent(id)}/complete`, {
        method: 'POST',
        body: JSON.stringify({ reopen }),
      }),
  },

  logic: {
    save: (
      projectId: string,
      body: {
        freeFormText: string;
        problemStatement?: string;
        steps: Array<Omit<LogicStep, 'projectId' | 'planId' | 'ownerId' | 'order'>>;
        createSnapshot?: boolean;
        snapshotLabel?: string;
      },
    ) =>
      request<ProjectWorkspaceData>(`/api/projects/${encodeURIComponent(projectId)}/logic`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    restoreVersion: (projectId: string, version: number) =>
      request<ProjectWorkspaceData>(
        `/api/projects/${encodeURIComponent(projectId)}/logic/versions/${version}/restore`,
        { method: 'POST' },
      ),
    review: (projectId: string) =>
      request<{ review: LogicReview; workspace: ProjectWorkspaceData }>(
        `/api/projects/${encodeURIComponent(projectId)}/logic/review`,
        { method: 'POST' },
      ),
    requestHint: (projectId: string, issueId: string, level: HintLevel) =>
      request<{ hint: HintHistoryEntry; cached: boolean }>(
        `/api/projects/${encodeURIComponent(projectId)}/logic/issues/${encodeURIComponent(issueId)}/hint`,
        { method: 'POST', body: JSON.stringify({ level }) },
      ),
    resolveIssue: (projectId: string, issueId: string, resolved: boolean) =>
      request<ProjectWorkspaceData>(
        `/api/projects/${encodeURIComponent(projectId)}/logic/issues/${encodeURIComponent(issueId)}/resolve`,
        { method: 'PATCH', body: JSON.stringify({ resolved }) },
      ),
    approval: (projectId: string, decision: 'approve' | 'reject' | 'reset_draft', note = '') =>
      request<ProjectWorkspaceData>(`/api/projects/${encodeURIComponent(projectId)}/logic/approval`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      }),
  },

  pseudocode: {
    save: (
      projectId: string,
      body: {
        content: string;
        stepMappings?: StepCodeMapping[];
        createSnapshot?: boolean;
        snapshotLabel?: string;
      },
    ) =>
      request<{ pseudocodeDocument: PseudocodeDocument }>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode`,
        { method: 'PUT', body: JSON.stringify(body) },
      ),
    restoreVersion: (projectId: string, version: number) =>
      request<ProjectWorkspaceData>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode/versions/${version}/restore`,
        { method: 'POST' },
      ),
    execute: (projectId: string, body: { code: string; inputs: string[] }) =>
      request<{ execution: ExecutionOutput; record: ExecutionResultRecord }>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode/execute`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    review: (projectId: string, code: string) =>
      request<{ review: PseudocodeReview; workspace: ProjectWorkspaceData }>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode/review`,
        { method: 'POST', body: JSON.stringify({ code }) },
      ),
    requestHint: (projectId: string, issueId: string, level: HintLevel) =>
      request<{ hint: HintHistoryEntry; cached: boolean }>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode/issues/${encodeURIComponent(issueId)}/hint`,
        { method: 'POST', body: JSON.stringify({ level }) },
      ),
    resolveIssue: (projectId: string, issueId: string, resolved: boolean) =>
      request<ProjectWorkspaceData>(
        `/api/projects/${encodeURIComponent(projectId)}/pseudocode/issues/${encodeURIComponent(issueId)}/resolve`,
        { method: 'PATCH', body: JSON.stringify({ resolved }) },
      ),
  },

  tests: {
    create: (
      projectId: string,
      body: { name: string; description: string; inputs: string[]; expectedOutput: string },
    ) =>
      request<{ testCase: TestCase }>(`/api/projects/${encodeURIComponent(projectId)}/tests`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    update: (
      projectId: string,
      testId: string,
      patch: Partial<{ name: string; description: string; inputs: string[]; expectedOutput: string }>,
    ) =>
      request<{ testCase: TestCase }>(
        `/api/projects/${encodeURIComponent(projectId)}/tests/${encodeURIComponent(testId)}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
      ),
    remove: (projectId: string, testId: string) =>
      request<{ deleted: boolean }>(
        `/api/projects/${encodeURIComponent(projectId)}/tests/${encodeURIComponent(testId)}`,
        { method: 'DELETE' },
      ),
    run: (projectId: string, code: string, testId?: string) =>
      request<{ suite: TestSuiteRunResult; workspace: ProjectWorkspaceData }>(
        `/api/projects/${encodeURIComponent(projectId)}/tests/run`,
        { method: 'POST', body: JSON.stringify({ code, testId }) },
      ),
  },

  progress: {
    get: () => request<LearningAnalytics>('/api/progress'),
  },
};
