import crypto from 'node:crypto';
import {
  buildTemplateExportMarkdown,
  sanitizeWorkflowForExport,
  slugify,
  type CloudExportRecord,
  type CloudProvider,
  type ProjectWorkspace,
} from '@glider/shared';
import { config } from '../config.js';

interface CloudTokenEntry {
  accessToken: string;
  expiresAt: number;
}

const tokenStore: Partial<Record<'google_drive' | 'onedrive', CloudTokenEntry>> = {};
const oauthStates = new Map<string, 'google_drive' | 'onedrive'>();

export interface CloudProviderStatus {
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

function isTokenValid(entry?: CloudTokenEntry): boolean {
  return Boolean(entry && entry.accessToken && entry.expiresAt > Date.now() + 10_000);
}

export function getCloudStatus(): CloudProviderStatus {
  const googleConfigured = Boolean(config.google.clientId && config.google.clientSecret);
  const onedriveConfigured = Boolean(config.onedrive.clientId && config.onedrive.clientSecret);

  return {
    googleDrive: {
      configured: googleConfigured,
      connected: isTokenValid(tokenStore.google_drive),
      authUrl: googleConfigured ? '/api/cloud/google/auth' : undefined,
      uploadPortalUrl: 'https://drive.google.com/drive/my-drive',
    },
    onedrive: {
      configured: onedriveConfigured,
      connected: isTokenValid(tokenStore.onedrive),
      authUrl: onedriveConfigured ? '/api/cloud/onedrive/auth' : undefined,
      uploadPortalUrl: 'https://onedrive.live.com/',
    },
  };
}

export function createGoogleAuthUrl(): string | null {
  if (!config.google.clientId) return null;
  const state = crypto.randomBytes(16).toString('hex');
  oauthStates.set(state, 'google_drive');
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.file',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function createOneDriveAuthUrl(): string | null {
  if (!config.onedrive.clientId) return null;
  const state = crypto.randomBytes(16).toString('hex');
  oauthStates.set(state, 'onedrive');
  const params = new URLSearchParams({
    client_id: config.onedrive.clientId,
    redirect_uri: config.onedrive.redirectUri,
    response_type: 'code',
    scope: 'Files.ReadWrite offline_access',
    state,
  });
  return `https://login.microsoftonline.com/${config.onedrive.tenant}/oauth2/v2.0/authorize?${params.toString()}`;
}

export async function handleGoogleCallback(code: string, state: string): Promise<void> {
  if (oauthStates.get(state) !== 'google_drive') {
    throw new Error('Invalid OAuth state for Google Drive');
  }
  oauthStates.delete(state);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: config.google.redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status})`);
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  tokenStore.google_drive = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
}

export async function handleOneDriveCallback(code: string, state: string): Promise<void> {
  if (oauthStates.get(state) !== 'onedrive') {
    throw new Error('Invalid OAuth state for OneDrive');
  }
  oauthStates.delete(state);
  const res = await fetch(`https://login.microsoftonline.com/${config.onedrive.tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.onedrive.clientId,
      client_secret: config.onedrive.clientSecret,
      redirect_uri: config.onedrive.redirectUri,
      grant_type: 'authorization_code',
      scope: 'Files.ReadWrite offline_access',
    }),
  });
  if (!res.ok) {
    throw new Error(`OneDrive token exchange failed (${res.status})`);
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  tokenStore.onedrive = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
}

export interface ExportResult {
  record: CloudExportRecord;
  content: string;
  mimeType: string;
  uploadPortalUrl?: string;
}

export async function exportProjectTemplate(
  project: ProjectWorkspace,
  options: {
    provider: CloudProvider;
    format: 'json' | 'markdown';
    accessToken?: string;
    sanitize?: boolean;
  },
): Promise<ExportResult> {
  const { provider, format, sanitize = true } = options;
  const exportWorkflow = sanitize
    ? sanitizeWorkflowForExport(project.workflow, { stripLocalPaths: true, redactSecrets: true })
    : project.workflow;

  const baseName = `${slugify(exportWorkflow.projectSetup.name || 'glider-template')}-template`;
  const fileName = format === 'json' ? `${baseName}.json` : `${baseName}.md`;
  const mimeType = format === 'json' ? 'application/json' : 'text/markdown';

  const content =
    format === 'json'
      ? JSON.stringify(
          {
            schemaVersion: '1.0',
            exportedFrom: 'Glider App Studio',
            sanitized: sanitize,
            exportedAt: new Date().toISOString(),
            projectId: project.id,
            workflow: exportWorkflow,
          },
          null,
          2,
        )
      : buildTemplateExportMarkdown(exportWorkflow);

  const id = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  if (provider === 'local') {
    return {
      record: {
        id,
        provider: 'local',
        fileName,
        format,
        status: 'downloaded_fallback',
        exportedAt: new Date().toISOString(),
        message: 'Exported locally for download.',
      },
      content,
      mimeType,
    };
  }

  const effectiveToken =
    options.accessToken?.trim() ||
    (provider === 'google_drive' && isTokenValid(tokenStore.google_drive)
      ? tokenStore.google_drive!.accessToken
      : provider === 'onedrive' && isTokenValid(tokenStore.onedrive)
        ? tokenStore.onedrive!.accessToken
        : '');

  if (provider === 'google_drive') {
    if (!effectiveToken) {
      return {
        record: {
          id,
          provider: 'google_drive',
          fileName,
          format,
          status: 'downloaded_fallback',
          exportedAt: new Date().toISOString(),
          externalUrl: 'https://drive.google.com/drive/my-drive',
          message:
            'Google Drive OAuth is not connected. Template downloaded locally — upload to Google Drive or configure GOOGLE_CLIENT_ID in .env.',
        },
        content,
        mimeType,
        uploadPortalUrl: 'https://drive.google.com/drive/my-drive',
      };
    }

    const boundary = `glider_boundary_${crypto.randomBytes(8).toString('hex')}`;
    const metadata = JSON.stringify({ name: fileName, mimeType });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      `Content-Type: ${mimeType}; charset=UTF-8`,
      '',
      content,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${effectiveToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      return {
        record: {
          id,
          provider: 'google_drive',
          fileName,
          format,
          status: 'failed',
          exportedAt: new Date().toISOString(),
          message: `Google Drive upload failed (${res.status}): ${errText.slice(0, 180)}`,
        },
        content,
        mimeType,
        uploadPortalUrl: 'https://drive.google.com/drive/my-drive',
      };
    }

    const uploaded = (await res.json()) as { id: string; name: string; webViewLink?: string };
    return {
      record: {
        id,
        provider: 'google_drive',
        fileName: uploaded.name || fileName,
        format,
        status: 'exported',
        exportedAt: new Date().toISOString(),
        externalUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
        message: 'Uploaded directly to Google Drive.',
      },
      content,
      mimeType,
    };
  }

  // OneDrive via Microsoft Graph
  if (!effectiveToken) {
    return {
      record: {
        id,
        provider: 'onedrive',
        fileName,
        format,
        status: 'downloaded_fallback',
        exportedAt: new Date().toISOString(),
        externalUrl: 'https://onedrive.live.com/',
        message:
          'OneDrive OAuth is not connected. Template downloaded locally — upload to OneDrive or configure ONEDRIVE_CLIENT_ID in .env.',
      },
      content,
      mimeType,
      uploadPortalUrl: 'https://onedrive.live.com/',
    };
  }

  const graphUrl = `https://graph.microsoft.com/v1.0/me/drive/root:/GliderAppStudio/${encodeURIComponent(fileName)}:/content`;
  const res = await fetch(graphUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${effectiveToken}`,
      'Content-Type': mimeType,
    },
    body: content,
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      record: {
        id,
        provider: 'onedrive',
        fileName,
        format,
        status: 'failed',
        exportedAt: new Date().toISOString(),
        message: `OneDrive upload failed (${res.status}): ${errText.slice(0, 180)}`,
      },
      content,
      mimeType,
      uploadPortalUrl: 'https://onedrive.live.com/',
    };
  }

  const uploaded = (await res.json()) as { name?: string; webUrl?: string };
  return {
    record: {
      id,
      provider: 'onedrive',
      fileName: uploaded.name || fileName,
      format,
      status: 'exported',
      exportedAt: new Date().toISOString(),
      externalUrl: uploaded.webUrl || 'https://onedrive.live.com/',
      message: 'Uploaded directly to OneDrive (/GliderAppStudio).',
    },
    content,
    mimeType,
  };
}
