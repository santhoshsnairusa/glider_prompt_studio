import type {
  AuthUser,
  CloudExportRecord,
  CloudProvider,
  ProjectWorkspace,
  ScaffoldLog,
  StackCatalogCategory,
  StackCatalogResponse,
  VerificationOutcome,
  VerificationRecord,
  WorkflowEvaluation,
  WorkflowState,
} from '@glider/shared';

export interface EvaluatedProject extends ProjectWorkspace {
  evaluation: WorkflowEvaluation;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  storage: {
    mode: 'mongodb' | 'local-fallback';
    connected: boolean;
  };
  timestamp: string;
}

export interface CloudStatusResponse {
  googleDrive: {
    configured: boolean;
    connected: boolean;
    authUrl?: string;
    uploadPortalUrl: string;
  };
  onedrive: {
    configured: boolean;
    connected: boolean;
    authUrl?: string;
    uploadPortalUrl: string;
  };
}

export interface BrowseDirectoryResponse {
  currentPath: string;
  parentPath: string | null;
  breadcrumbs: { label: string; path: string }[];
  drives: string[];
  quickPaths: { label: string; path: string }[];
  directories: { name: string; path: string }[];
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),

  getMe: () => request<{ user: AuthUser | null }>('/api/auth/me'),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getCloudStatus: () => request<CloudStatusResponse>('/api/cloud/status'),

  listProjects: () => request<{ projects: EvaluatedProject[] }>('/api/projects'),

  createProject: (payload: { name?: string; localWorkspacePath?: string; workflow?: WorkflowState }) =>
    request<{ project: EvaluatedProject }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveWorkflow: (projectId: string, workflow: WorkflowState) =>
    request<{ project: EvaluatedProject }>(`/api/projects/${encodeURIComponent(projectId)}/workflow`, {
      method: 'PUT',
      body: JSON.stringify({ workflow }),
    }),

  deleteProject: (projectId: string) =>
    request<{ deleted: boolean }>(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    }),

  shareProject: (projectId: string, email: string, role: 'viewer' | 'editor') =>
    request<{ project: EvaluatedProject }>(`/api/projects/${encodeURIComponent(projectId)}/share`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),

  unshareProject: (projectId: string, email: string) =>
    request<{ project: EvaluatedProject }>(
      `/api/projects/${encodeURIComponent(projectId)}/share/${encodeURIComponent(email)}`,
      { method: 'DELETE' },
    ),

  scaffoldWorkspace: (projectId: string, options: { dryRun?: boolean; overwrite?: boolean }) =>
    request<{
      dryRun: boolean;
      scaffoldLog: ScaffoldLog;
      localSync?: { synced: boolean; targetPath: string; writtenPaths: string[]; errors: string[]; syncedAt: string };
      project: EvaluatedProject;
    }>(
      `/api/projects/${encodeURIComponent(projectId)}/scaffold`,
      {
        method: 'POST',
        body: JSON.stringify(options),
      },
    ),

  syncProjectLocal: (projectId: string) =>
    request<{
      localSync: { synced: boolean; targetPath: string; writtenPaths: string[]; errors: string[]; syncedAt: string };
    }>(`/api/projects/${encodeURIComponent(projectId)}/local-sync`, {
      method: 'POST',
    }),

  initGit: (projectId: string) =>
    request<{ ok: boolean; output: string; project: EvaluatedProject }>(
      `/api/projects/${encodeURIComponent(projectId)}/git-init`,
      { method: 'POST' },
    ),

  saveDraft: (projectId: string, payload: { title: string; content: string; notes?: string }) =>
    request<{ project: EvaluatedProject }>(`/api/projects/${encodeURIComponent(projectId)}/drafts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteDraft: (projectId: string, draftId: string) =>
    request<{ project: EvaluatedProject }>(
      `/api/projects/${encodeURIComponent(projectId)}/drafts/${encodeURIComponent(draftId)}`,
      { method: 'DELETE' },
    ),

  recordVerification: (
    projectId: string,
    payload: {
      outcome: VerificationOutcome;
      summary: string;
      testsRun: string;
      evidenceNotes: string;
      commitOrPrRef: string;
      verifiedBy: string;
    },
  ) =>
    request<{ record: VerificationRecord; project: EvaluatedProject }>(
      `/api/projects/${encodeURIComponent(projectId)}/verification`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  exportTemplate: (
    projectId: string,
    payload: { provider: CloudProvider; format: 'json' | 'markdown'; accessToken?: string; sanitize?: boolean },
  ) =>
    request<{
      exportRecord: CloudExportRecord;
      content: string;
      mimeType: string;
      uploadPortalUrl?: string;
      localExportSavedPath?: string;
      project: EvaluatedProject;
    }>(`/api/projects/${encodeURIComponent(projectId)}/export`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFullBackup: (sanitize = false) =>
    request<{
      schemaVersion: string;
      exportedFrom: string;
      backupType: string;
      sanitized: boolean;
      exportedAt: string;
      projectCount: number;
      projects: ProjectWorkspace[];
    }>(`/api/projects/backup/all?sanitize=${sanitize ? 'true' : 'false'}`),

  restoreBackup: (projects: ProjectWorkspace[], overwrite = false) =>
    request<{
      restored: { createdCount: number; updatedCount: number; skippedCount: number };
      projects: EvaluatedProject[];
    }>('/api/projects/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ projects, overwrite }),
    }),

  getFsCapabilities: () =>
    request<{ serverLocalFsAvailable: boolean }>('/api/fs/capabilities'),

  browseDirectory: (dirPath?: string) =>
    request<BrowseDirectoryResponse>(
      `/api/fs/browse${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`,
    ),

  createDirectory: (parentPath: string, folderName: string) =>
    request<{ createdPath: string }>('/api/fs/mkdir', {
      method: 'POST',
      body: JSON.stringify({ parentPath, folderName }),
    }),

  getStackCatalog: () => request<StackCatalogResponse>('/api/settings/catalog'),

  addStackCatalogItem: (category: StackCatalogCategory, value: string) =>
    request<StackCatalogResponse>('/api/settings/catalog/items', {
      method: 'POST',
      body: JSON.stringify({ category, value }),
    }),

  removeStackCatalogItem: (category: StackCatalogCategory, value: string) =>
    request<StackCatalogResponse>('/api/settings/catalog/items', {
      method: 'DELETE',
      body: JSON.stringify({ category, value }),
    }),

  resetStackCatalog: (category?: StackCatalogCategory) =>
    request<StackCatalogResponse>('/api/settings/catalog/reset', {
      method: 'POST',
      body: JSON.stringify(category ? { category } : {}),
    }),

  submitFeedback: (payload: {
    rating: number;
    comment: string;
    trigger: 'prompt_generated' | 'project_completed' | 'manual';
    projectId?: string;
    projectName?: string;
    senderName?: string;
    senderEmail: string;
  }) =>
    request<{
      ok: boolean;
      message: string;
      feedback: {
        feedbackId: string;
        rating: number;
        emailSubject: string;
        deliveryStatus: 'sent' | 'queued_smtp_unconfigured' | 'failed';
        submittedAt: string;
      };
    }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
