import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankWorkflow } from './defaults.js';
import { buildProjectArtifactFiles } from './projectFiles.js';
import type { ProjectWorkspace } from './types.js';

describe('Project local artifact files builder', () => {
  it('builds workflow, spec, prompt, drafts, verification log, and sanitized export files under .glider/', () => {
    const wf = createBlankWorkflow('Local Test Project', 'C:\\WorkSpace\\LocalTest');
    wf.prompt.generatedPrompt = '# Implement Checkout\nBuild checkout endpoint with tests.';
    wf.prompt.editedPrompt = wf.prompt.generatedPrompt;
    wf.prompt.tokenEstimate = 14;
    wf.prompt.drafts = [
      {
        id: 'draft-abc123',
        title: 'Checkout v1',
        content: 'Draft prompt content',
        style: 'implementation',
        tokenEstimate: 5,
        savedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    wf.verification.records = [
      {
        id: 'vr-1',
        outcome: 'passed',
        summary: 'All checkout tests passed.',
        testsRun: 'npm test',
        evidenceNotes: 'Verified locally',
        commitOrPrRef: 'feat/checkout',
        verifiedBy: 'Alice',
        criteriaPassedCount: 2,
        criteriaTotalCount: 2,
        recordedAt: '2026-01-01T01:00:00.000Z',
      },
    ];

    const project: ProjectWorkspace = {
      id: 'local-test-project-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T01:00:00.000Z',
      workflow: wf,
    };

    const files = buildProjectArtifactFiles(project, [
      { fileName: '../../evil/checkout-template.json', content: '{"ok":true}' },
    ]);

    const paths = files.map((f) => f.relativePath);
    assert.ok(paths.includes('.glider/workflow.json'));
    assert.ok(paths.includes('.glider/project-spec.md'));
    assert.ok(paths.includes('.glider/prompts/latest-prompt.md'));
    assert.ok(paths.some((p) => p.startsWith('.glider/drafts/checkout-v1')));
    assert.ok(paths.includes('.glider/verification/verification-log.md'));
    // Path traversal segments must be stripped from export file names
    assert.ok(paths.includes('.glider/exports/checkout-template.json'));
    assert.ok(!paths.some((p) => p.includes('..')));
  });
});
