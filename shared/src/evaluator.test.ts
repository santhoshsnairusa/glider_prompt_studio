import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankWorkflow,
  createSampleProject,
  evaluateWorkflow,
  generateCodingPrompt,
  computeWorkflowFingerprint,
  estimateTokens,
} from './index.js';

describe('Workflow evaluation & milestone separation', () => {
  it('keeps implementation verification incomplete even after prompt generation completes', () => {
    const project = createSampleProject('test-1');
    const promptText = generateCodingPrompt(project.workflow);
    project.workflow.prompt.generatedPrompt = promptText;
    project.workflow.prompt.editedPrompt = promptText;
    project.workflow.prompt.sourceFingerprint = computeWorkflowFingerprint(project.workflow);
    project.workflow.prompt.generatedAt = new Date().toISOString();
    project.workflow.prompt.tokenEstimate = estimateTokens(promptText).tokens;

    const evalResult = evaluateWorkflow(project);
    assert.equal(evalResult.steps.prompt.status, 'complete');
    assert.equal(evalResult.milestones.promptGeneration.completed, true);

    // Verification must remain NOT complete because no result was recorded
    assert.equal(evalResult.steps.verify_results.status, 'not_started');
    assert.equal(evalResult.milestones.implementationVerification.completed, false);
  });

  it('marks verification complete only when a passing result is recorded and blocked when failed', () => {
    const project = createSampleProject('test-2');
    const now = new Date().toISOString();

    // Failed record -> blocked
    const failedRec = {
      id: 'vr-1',
      outcome: 'failed' as const,
      summary: 'Unit tests failed on status transition',
      testsRun: 'npm test',
      evidenceNotes: '',
      commitOrPrRef: '',
      verifiedBy: 'QA',
      criteriaPassedCount: 1,
      criteriaTotalCount: 3,
      recordedAt: now,
    };
    project.workflow.verification.records = [failedRec];
    project.workflow.verification.latestRecord = failedRec;

    let evalResult = evaluateWorkflow(project);
    assert.equal(evalResult.steps.verify_results.status, 'blocked');
    assert.equal(evalResult.milestones.implementationVerification.completed, false);

    // Passed record -> complete
    const passedRec = {
      ...failedRec,
      id: 'vr-2',
      outcome: 'passed' as const,
      summary: 'All acceptance criteria and tests passed',
      criteriaPassedCount: 3,
    };
    project.workflow.verification.records = [passedRec, failedRec];
    project.workflow.verification.latestRecord = passedRec;

    evalResult = evaluateWorkflow(project);
    assert.equal(evalResult.steps.verify_results.status, 'complete');
    assert.equal(evalResult.milestones.implementationVerification.completed, true);
  });

  it('detects stale prompt when earlier decisions change and reports missing info on blank workflow', () => {
    const blank = {
      id: 'blank-1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      workflow: createBlankWorkflow(),
    };
    const blankEval = evaluateWorkflow(blank);
    assert.equal(blankEval.steps.project_setup.status, 'not_started');
    assert.ok(blankEval.steps.project_setup.missingInfo.length >= 2);
    assert.equal(blankEval.steps.workspace_git.status, 'blocked'); // missing local workspace path

    const sample = createSampleProject('test-3');
    const promptText = generateCodingPrompt(sample.workflow);
    sample.workflow.prompt.generatedPrompt = promptText;
    sample.workflow.prompt.editedPrompt = promptText;
    sample.workflow.prompt.sourceFingerprint = computeWorkflowFingerprint(sample.workflow);

    // Revisit Step 2 and change architecture
    sample.workflow.stackArchitecture.architecturePattern = 'Hexagonal (Ports & Adapters)';
    const afterChange = evaluateWorkflow(sample);
    assert.equal(afterChange.promptIsStale, true);
    assert.equal(afterChange.steps.prompt.status, 'in_progress');
  });
});
