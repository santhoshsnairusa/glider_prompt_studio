import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import http, { type Server } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';
import { clearAiStatusCache } from './services/aiService.js';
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

    // 8b. Per-user Prompt Editor theme & semantic highlighting preferences (GPS-UI-001)
    const defaultPrefsRes = await fetch(`${baseUrl}/api/settings/prompt-editor`, {
      headers: authHeaders(userAToken),
    });
    assert.equal(defaultPrefsRes.status, 200);
    const defaultPrefsData = (await defaultPrefsRes.json()) as any;
    assert.equal(defaultPrefsData.preferences.themeId, 'glider_midnight');

    const savePrefsRes = await fetch(`${baseUrl}/api/settings/prompt-editor`, {
      method: 'PUT',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        preferences: {
          themeId: 'deep_ocean',
          fontSize: 16,
          disabledCategories: ['comments'],
          customColors: { architecture: '#C084FC' },
        },
      }),
    });
    assert.equal(savePrefsRes.status, 200);
    const savedPrefsData = (await savePrefsRes.json()) as any;
    assert.equal(savedPrefsData.preferences.themeId, 'deep_ocean');
    assert.equal(savedPrefsData.preferences.fontSize, 16);

    // User B remains isolated with default Glider Midnight theme
    const userBPrefsRes = await fetch(`${baseUrl}/api/settings/prompt-editor`, {
      headers: authHeaders(userBToken),
    });
    assert.equal(userBPrefsRes.status, 200);
    const userBPrefs = (await userBPrefsRes.json()) as any;
    assert.equal(userBPrefs.preferences.themeId, 'glider_midnight');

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

    // 10. Open Project local check + Read-Only Reverse Engineering discovery
    const unauthCheckRes = await fetch(`${baseUrl}/api/discovery/check-local`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ localPath: tempScaffoldDir, authorized: false }),
    });
    assert.equal(unauthCheckRes.status, 400);

    // tempScaffoldDir has .glider/workflow.json from earlier scaffold
    const hasMetaRes = await fetch(`${baseUrl}/api/discovery/check-local`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({ localPath: tempScaffoldDir, authorized: true }),
    });
    assert.equal(hasMetaRes.status, 200);
    const hasMetaData = (await hasMetaRes.json()) as any;
    assert.equal(hasMetaData.hasGliderMetadata, true);

    // Read-only reverse engineering via snapshot (undocumented legacy project)
    const revRes = await fetch(`${baseUrl}/api/discovery/analyze`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        sourceType: 'snapshot',
        folderName: 'legacy-orders-api',
        files: [
          {
            relativePath: 'package.json',
            content: JSON.stringify({
              name: 'legacy-orders-api',
              description: 'Order processing backend service',
              dependencies: { express: '^4.21.0', mongoose: '^8.0.0', jsonwebtoken: '^9.0.0' },
              devDependencies: { typescript: '^5.7.0', vitest: '^2.0.0' },
            }),
          },
          {
            relativePath: 'src/routes/orders.ts',
            content: "import { Router } from 'express';\nconst router = Router();\nrouter.get('/orders', requireAuth, listOrders);\nrouter.post('/orders', requireAuth, createOrder);\n",
          },
        ],
      }),
    });
    assert.equal(revRes.status, 200);
    const revData = (await revRes.json()) as any;
    assert.equal(revData.result.readOnlyVerified, true);
    assert.equal(revData.result.fields.backend.value, 'Node.js + Express');
    assert.equal(revData.result.fields.backend.classification, 'discovered');
    assert.ok(revData.result.apiEndpoints.length >= 2);
    assert.ok(revData.result.stories.length >= 1);
    // Must never fabricate previous prompts
    assert.equal(revData.result.populatedWorkflow.prompt.generatedPrompt, '');
    assert.equal(revData.result.populatedWorkflow.prompt.editedPrompt, '');

    // 11. Standalone Prompt Optimizer sessions (no project required + immutable original + per-user isolation)
    const optV1Res = await fetch(`${baseUrl}/api/optimizer/sessions`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        title: 'Standalone Prompt Test',
        sourceType: 'paste',
        originalPrompt: 'Hello AI, please make sure to write unit tests.',
        optimizedPrompt: 'Write unit tests.',
        strategy: 'balanced',
        targetModel: 'gpt-4o',
        originalTokens: 12,
        optimizedTokens: 4,
        tokensSaved: 8,
        reductionPct: 66.7,
        estimatedCostSavingsUsd: 0.00002,
        acceptedSuggestionIds: ['remove_filler_phrases'],
        rejectedSuggestionIds: [],
      }),
    });
    assert.equal(optV1Res.status, 201);
    const optV1Data = (await optV1Res.json()) as any;
    const optSessionId = optV1Data.session.id;
    assert.equal(optV1Data.session.versions.length, 1);

    // Append v2 -> originalPrompt must remain unchanged
    const optV2Res = await fetch(`${baseUrl}/api/optimizer/sessions`, {
      method: 'POST',
      headers: authHeaders(userAToken),
      body: JSON.stringify({
        sessionId: optSessionId,
        title: 'Standalone Prompt Test',
        originalPrompt: 'Attempted overwrite should be ignored',
        optimizedPrompt: 'Write concise unit tests.',
        strategy: 'aggressive',
        targetModel: 'claude-3.7-sonnet',
        originalTokens: 12,
        optimizedTokens: 5,
        tokensSaved: 7,
        reductionPct: 58.3,
      }),
    });
    assert.equal(optV2Res.status, 200);
    const optV2Data = (await optV2Res.json()) as any;
    assert.equal(optV2Data.session.versions.length, 2);
    assert.equal(optV2Data.session.originalPrompt, 'Hello AI, please make sure to write unit tests.');

    // User B must NOT see User A's optimization sessions
    const listOptB = await fetch(`${baseUrl}/api/optimizer/sessions`, { headers: authHeaders(userBToken) });
    const optBData = (await listOptB.json()) as any;
    assert.ok(!optBData.sessions.some((s: any) => s.id === optSessionId));

    // Clean up standalone optimizer session
    const delOptRes = await fetch(`${baseUrl}/api/optimizer/sessions/${optSessionId}`, {
      method: 'DELETE',
      headers: authHeaders(userAToken),
    });
    assert.equal(delOptRes.status, 200);
  });

  it('integrates with Ollama AI service for status, verify, enhance-prompt, optimize-prompt, suggest-story, and brainstorm', async () => {
    // Start a local mock Ollama server implementing /v1/models and /v1/chat/completions
    const mockOllama = http.createServer((req, res) => {
      if (req.url === '/v1/models' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            object: 'list',
            data: [{ id: 'qwen2.5:1.5b', object: 'model' }],
          }),
        );
        return;
      }

      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          const parsed = JSON.parse(body || '{}') as {
            model?: string;
            messages?: { role: string; content: string }[];
          };
          const sys = parsed.messages?.[0]?.content || '';
          let content = '## Refined Prompt\n- Implement clean endpoint with validation.';
          if (sys.includes('Brainstorm Studio')) {
            content = JSON.stringify({
              refinedTitle: 'Audit Log CSV Export',
              refinedSummary: 'Provide on-demand CSV audit exports for compliance teams.',
              stories: [
                {
                  title: 'Build CSV Export Endpoint',
                  summary: 'Stream filtered audit entries as CSV.',
                  acceptanceCriteria: ['Returns text/csv with Content-Disposition header.'],
                },
              ],
              tradeoffs: ['Large exports may require streaming pagination.'],
            });
          } else if (sys.includes('acceptanceCriteria')) {
            content = JSON.stringify({
              refinedSummary: 'Allow users to export filtered audit logs as CSV.',
              acceptanceCriteria: [
                'Given an authenticated admin, when exporting audit logs, then a CSV downloads within 3 seconds.',
                'Only records matching the selected date range are included.',
              ],
              impactedAreas: 'server/src/routes, client/src/components',
              technicalConstraints: 'Must stream rows and never expose secrets.',
              nonGoals: 'Scheduled email exports.',
            });
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              id: 'chatcmpl-mock',
              model: parsed.model || 'qwen2.5:1.5b',
              choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
              usage: { prompt_tokens: 42, completion_tokens: 28, total_tokens: 70 },
            }),
          );
        });
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => mockOllama.listen(0, '127.0.0.1', () => resolve()));
    const addr = mockOllama.address();
    assert.ok(addr && typeof addr === 'object');
    const mockUrl = `http://127.0.0.1:${addr.port}/v1/chat/completions`;

    const prevEndpoint = config.ai.endpointUrl;
    const prevModel = config.ai.model;
    config.ai.endpointUrl = mockUrl;
    config.ai.model = 'qwen2.5:1.5b';
    clearAiStatusCache();

    try {
      // 1. Live status should report Green & connected
      const statusRes = await fetch(`${baseUrl}/api/ai/status?force=true`);
      assert.equal(statusRes.status, 200);
      const statusData = (await statusRes.json()) as any;
      assert.equal(statusData.connected, true);
      assert.equal(statusData.iconStatus, 'green');
      assert.equal(statusData.model, 'qwen2.5:1.5b');
      assert.ok(statusData.availableModels.includes('qwen2.5:1.5b'));

      // 2. Unauthenticated enhance-prompt must be rejected (401)
      const unauthEnhance = await fetch(`${baseUrl}/api/ai/enhance-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Build API' }),
      });
      assert.equal(unauthEnhance.status, 401);

      // 3. Authenticated enhance-prompt
      const enhanceRes = await fetch(`${baseUrl}/api/ai/enhance-prompt`, {
        method: 'POST',
        headers: authHeaders(userAToken),
        body: JSON.stringify({
          prompt: 'Build a user profile API endpoint with validation.',
          projectName: 'Demo App',
          style: 'detailed',
        }),
      });
      assert.equal(enhanceRes.status, 200);
      const enhanceData = (await enhanceRes.json()) as any;
      assert.ok(enhanceData.enhancedPrompt.includes('Refined Prompt'));
      assert.equal(enhanceData.usage.totalTokens, 70);

      // 4. Authenticated optimize-prompt
      const optRes = await fetch(`${baseUrl}/api/ai/optimize-prompt`, {
        method: 'POST',
        headers: authHeaders(userAToken),
        body: JSON.stringify({
          prompt: 'Please kindly build a clean endpoint.',
          strategy: 'balanced',
        }),
      });
      assert.equal(optRes.status, 200);
      const optData = (await optRes.json()) as any;
      assert.ok(optData.optimizedPrompt.length > 0);

      // 5. Authenticated suggest-story (structured JSON parsing)
      const storyRes = await fetch(`${baseUrl}/api/ai/suggest-story`, {
        method: 'POST',
        headers: authHeaders(userAToken),
        body: JSON.stringify({
          kind: 'feature',
          title: 'Audit Log CSV Export',
          summary: 'Export filtered audit logs as CSV.',
        }),
      });
      assert.equal(storyRes.status, 200);
      const storyData = (await storyRes.json()) as any;
      assert.equal(storyData.acceptanceCriteria.length, 2);
      assert.ok(storyData.technicalConstraints.includes('secrets'));

      // 6. Authenticated brainstorm
      const brainRes = await fetch(`${baseUrl}/api/ai/brainstorm`, {
        method: 'POST',
        headers: authHeaders(userAToken),
        body: JSON.stringify({
          title: 'Audit export',
          notes: 'Compliance teams need CSV downloads',
        }),
      });
      assert.equal(brainRes.status, 200);
      const brainData = (await brainRes.json()) as any;
      assert.equal(brainData.stories.length, 1);
      assert.equal(brainData.tradeoffs.length, 1);

      // 7. Verify reports Orange when targeting an unavailable model
      const missingModelRes = await fetch(`${baseUrl}/api/ai/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpointUrl: mockUrl, model: 'nonexistent-model:99b' }),
      });
      assert.equal(missingModelRes.status, 200);
      const missingModelData = (await missingModelRes.json()) as any;
      assert.equal(missingModelData.connected, false);
      assert.equal(missingModelData.iconStatus, 'orange');
    } finally {
      config.ai.endpointUrl = prevEndpoint;
      config.ai.model = prevModel;
      clearAiStatusCache();
      await new Promise<void>((resolve) => mockOllama.close(() => resolve()));
    }
  });
});
