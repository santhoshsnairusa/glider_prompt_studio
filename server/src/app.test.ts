import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';
import { projectStore } from './storage/projectStore.js';
import { userStore } from './storage/userStore.js';

describe('Glider App Studio API & Multi-User Segregation', () => {
  let server: Server;
  let baseUrl: string;
  let createdProjectId: string;
  let tempScaffoldDir: string;
  let userAToken: string;
  let userBToken: string;
  let userAId: string;
  let userBEmail: string;

  const authHeaders = (token: string) => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  });

  before(async () => {
    // Prevent automated test runs from sending live SMTP emails
    config.feedback.smtpHost = '';
    await projectStore.init();
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
    tempScaffoldDir = path.join(os.tmpdir(), `glider-scaffold-test-${Date.now()}`);
  });

  after(async () => {
    if (createdProjectId && userAToken) {
      await fetch(`${baseUrl}/api/projects/${createdProjectId}`, {
        method: 'DELETE',
        headers: authHeaders(userAToken),
      });
    }
    await fs.rm(tempScaffoldDir, { recursive: true, force: true });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it('enforces per-user project isolation, Team/Enterprise sharing gates, scaffolding, drafts, and feedback', async () => {
    // 0. Unauthenticated requests must be rejected
    const unauthRes = await fetch(`${baseUrl}/api/projects`);
    assert.equal(unauthRes.status, 401);

    // Register User A & User B
    const stamp = Date.now();
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice Owner',
        email: `alice-${stamp}@example.com`,
        password: 'password123',
      }),
    });
    assert.equal(regA.status, 201);
    const dataA = (await regA.json()) as any;
    userAToken = dataA.token;
    userAId = dataA.user.id;

    userBEmail = `bob-${stamp}@example.com`;
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bob Teammate',
        email: userBEmail,
        password: 'password123',
      }),
    });
    assert.equal(regB.status, 201);
    const dataB = (await regB.json()) as any;
    userBToken = dataB.token;

    // 1. User A creates a private project
    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        name: 'Integration Test App',
        localWorkspacePath: tempScaffoldDir,
      }),
    });
    assert.equal(createRes.status, 201);
    const { project } = (await createRes.json()) as any;
    createdProjectId = project.id;
    assert.equal(project.workflow.projectSetup.name, 'Integration Test App');

    // Verify User B CANNOT see or access User A's project
    const listBRes = await fetch(`${baseUrl}/api/projects`, { headers: authHeaders(userBToken) });
    const listB = (await listBRes.json()) as any;
    assert.ok(!listB.projects.some((p: any) => p.id === createdProjectId), 'User B must not see User A project');

    const getBRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}`, {
      headers: authHeaders(userBToken),
    });
    assert.equal(getBRes.status, 404);

    // Free plan user cannot share (requires Team or Enterprise)
    const freeShareRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/share`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ email: userBEmail, role: 'viewer' }),
    });
    assert.equal(freeShareRes.status, 403);
    const freeShareData = (await freeShareRes.json()) as any;
    assert.equal(freeShareData.code, 'UPGRADE_REQUIRED');

    // Upgrade User A to Team plan -> can share with User B as read-only viewer
    await userStore.updatePlan(userAId, 'team');
    const teamShareRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/share`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ email: userBEmail, role: 'viewer' }),
    });
    assert.equal(teamShareRes.status, 200);

    // User B can now view the shared project, but cannot edit or delete it
    const sharedViewB = await fetch(`${baseUrl}/api/projects/${createdProjectId}`, {
      headers: authHeaders(userBToken),
    });
    assert.equal(sharedViewB.status, 200);
    const sharedEditB = await fetch(`${baseUrl}/api/projects/${createdProjectId}/workflow`, {
      method: 'PUT',
      headers: authHeaders(userBToken),
      body: JSON.stringify({ workflow: project.workflow }),
    });
    assert.equal(sharedEditB.status, 403);

    // 2. User A updates workflow with stack & prompt
    project.workflow.projectSetup.description = 'End-to-end test project';
    project.workflow.stackArchitecture.frontend = 'React 19 (Vite)';
    project.workflow.stackArchitecture.backend = 'Node.js + Express';
    project.workflow.stackArchitecture.architecturePattern = 'Modular Monolith';
    project.workflow.stackArchitecture.noDatabaseRequired = true;
    project.workflow.prompt.generatedPrompt = '# Test Prompt\nBuild the feature.';
    project.workflow.prompt.editedPrompt = '# Test Prompt\nBuild the feature.';

    const putRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/workflow`, {
      method: 'PUT',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ workflow: project.workflow }),
    });
    assert.equal(putRes.status, 200);
    const putData = (await putRes.json()) as any;
    assert.equal(putData.project.evaluation.milestones.promptGeneration.completed, true);
    assert.equal(putData.project.evaluation.milestones.implementationVerification.completed, false);

    // 3. Scaffold local workspace
    const scaffoldRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/scaffold`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ dryRun: false, overwrite: false }),
    });
    assert.equal(scaffoldRes.status, 200);
    const scaffoldData = (await scaffoldRes.json()) as any;
    assert.equal(scaffoldData.scaffoldLog.errors.length, 0);
    assert.ok(scaffoldData.scaffoldLog.createdPaths.includes('README.md'));
    const readmeExists = await fs
      .access(path.join(tempScaffoldDir, 'README.md'))
      .then(() => true)
      .catch(() => false);
    assert.equal(readmeExists, true);
    const gliderWorkflowExists = await fs
      .access(path.join(tempScaffoldDir, '.glider', 'workflow.json'))
      .then(() => true)
      .catch(() => false);
    assert.equal(gliderWorkflowExists, true);
    const gliderPromptExists = await fs
      .access(path.join(tempScaffoldDir, '.glider', 'prompts', 'latest-prompt.md'))
      .then(() => true)
      .catch(() => false);
    assert.equal(gliderPromptExists, true);

    // 4. Save draft -> also synced into <localWorkspacePath>/.glider/drafts/
    const draftRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/drafts`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ title: 'Initial Draft' }),
    });
    assert.equal(draftRes.status, 201);
    const draftFiles = await fs.readdir(path.join(tempScaffoldDir, '.glider', 'drafts'));
    assert.ok(draftFiles.some((f) => f.startsWith('initial-draft') && f.endsWith('.md')));

    // 5. Record verification result -> only now does Verify results become Complete, and verification log synced locally
    const verifyRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/verification`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        outcome: 'passed',
        summary: 'All API and UI tests passed cleanly',
        testsRun: 'npm test',
      }),
    });
    assert.equal(verifyRes.status, 201);
    const verifyData = (await verifyRes.json()) as any;
    assert.equal(verifyData.project.evaluation.steps.verify_results.status, 'complete');
    assert.equal(verifyData.project.evaluation.milestones.implementationVerification.completed, true);
    const verifyLogExists = await fs
      .access(path.join(tempScaffoldDir, '.glider', 'verification', 'verification-log.md'))
      .then(() => true)
      .catch(() => false);
    assert.equal(verifyLogExists, true);

    // 5b. Export template locally -> saved inside <localWorkspacePath>/.glider/exports/
    const exportRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/export`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ provider: 'local', format: 'json', sanitize: true }),
    });
    assert.equal(exportRes.status, 200);
    const exportData = (await exportRes.json()) as any;
    assert.ok(exportData.localExportSavedPath?.includes('.glider/exports/'));

    // 6. Export full personal backup (strictly User A's owned projects)
    const backupRes = await fetch(`${baseUrl}/api/projects/backup/all?sanitize=true`, {
      headers: authHeaders(userAToken),
    });
    assert.equal(backupRes.status, 200);
    const backupData = (await backupRes.json()) as any;
    const backedUp = backupData.projects.find((p: any) => p.id === createdProjectId);
    assert.ok(backedUp);
    assert.equal(backedUp.workflow.projectSetup.localWorkspacePath, './workspace');

    // 7. Local filesystem browsing requires auth AND blocks remote forwarded clients from touching server disk
    const unauthBrowseRes = await fetch(`${baseUrl}/api/fs/browse?path=${encodeURIComponent(tempScaffoldDir)}`);
    assert.equal(unauthBrowseRes.status, 401);

    const browseRes = await fetch(`${baseUrl}/api/fs/browse?path=${encodeURIComponent(tempScaffoldDir)}`, {
      headers: authHeaders(userAToken),
    });
    assert.equal(browseRes.status, 200);

    const remoteBrowseRes = await fetch(`${baseUrl}/api/fs/browse?path=${encodeURIComponent(tempScaffoldDir)}`, {
      headers: {
        ...authHeaders(userAToken),
        'X-Forwarded-For': '203.0.113.42',
      },
    });
    assert.equal(remoteBrowseRes.status, 403);
    const remoteBrowseBody = (await remoteBrowseRes.json()) as any;
    assert.equal(remoteBrowseBody.code, 'LOCAL_MACHINE_ONLY');

    const remoteScaffoldRes = await fetch(`${baseUrl}/api/projects/${createdProjectId}/scaffold`, {
      method: 'POST',
      headers: {
        ...authHeaders(userAToken),
        'X-Forwarded-For': '203.0.113.42',
      },
      body: JSON.stringify({ dryRun: false, overwrite: false }),
    });
    assert.equal(remoteScaffoldRes.status, 403);

    // 7b. Public health endpoint must NOT expose mongodbUri or lastError
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthData = (await healthRes.json()) as any;
    assert.equal(healthData.ok, true);
    assert.equal('mongodbUri' in healthData.storage, false);
    assert.equal('lastError' in healthData.storage, false);

    // 8. Per-user Stack & Architecture catalog settings
    const customItem = `CustomTestArch-${Date.now()}`;
    const addCatRes = await fetch(`${baseUrl}/api/settings/catalog/items`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ category: 'architecturePatterns', value: customItem }),
    });
    assert.equal(addCatRes.status, 201);
    // Verify User B does NOT see User A's private custom catalog item
    const catBRes = await fetch(`${baseUrl}/api/settings/catalog`, { headers: authHeaders(userBToken) });
    const catB = (await catBRes.json()) as any;
    assert.ok(!catB.catalog.architecturePatterns.includes(customItem));

    // 9. Customer feedback submission
    const fbMissingEmailRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: 5,
        comment: 'Missing email should be rejected',
        trigger: 'prompt_generated',
      }),
    });
    assert.equal(fbMissingEmailRes.status, 400);

    const fbRes = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: 5,
        senderEmail: 'customer@acme.io',
        comment: 'Great workflow and token optimizer!',
        trigger: 'prompt_generated',
        projectId: createdProjectId,
        projectName: 'Integration Test App',
      }),
    });
    assert.equal(fbRes.status, 201);
    const fbRaw = await fbRes.text();
    assert.ok(!fbRaw.toLowerCase().includes('sales@nexawaretech.com'));
    const fbData = JSON.parse(fbRaw) as any;
    assert.ok(fbData.feedback.emailSubject.includes('Glider App Studio'));
    assert.ok(fbData.feedback.emailSubject.includes('5/5'));
  });
});
