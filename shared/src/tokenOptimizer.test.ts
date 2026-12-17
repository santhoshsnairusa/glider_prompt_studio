import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePromptForOptimization,
  applyTokenOptimizations,
  createSampleProject,
  generateCodingPrompt,
} from './index.js';

describe('Token Optimizer engine', () => {
  it('analyzes a generated coding prompt and returns actionable savings suggestions', () => {
    const project = createSampleProject('opt-1');
    const prompt = generateCodingPrompt(project.workflow);

    const report = analyzePromptForOptimization(prompt, project.workflow);
    assert.ok(report.originalTokens > 100);
    assert.ok(report.suggestions.length >= 2, 'Expected at least 2 optimization suggestions');
    assert.ok(report.potentialSavings > 15, `Expected meaningful savings, got ${report.potentialSavings}`);
    assert.ok(report.optimizedTokens < report.originalTokens);
  });

  it('applies selected suggestions to reduce tokens while preserving core task and acceptance criteria', () => {
    const project = createSampleProject('opt-2');
    const prompt =
      generateCodingPrompt(project.workflow) +
      '\n\n\nPlease make sure to utilize clean types in order to avoid runtime errors.\n';

    const report = analyzePromptForOptimization(prompt, project.workflow);
    const safeIds = report.suggestions.filter((s) => s.risk === 'safe').map((s) => s.id);
    assert.ok(safeIds.length > 0);

    const applied = applyTokenOptimizations(prompt, safeIds, project.workflow);
    assert.ok(applied.savedTokens > 0);
    assert.equal(applied.afterTokens, applied.beforeTokens - applied.savedTokens);
    // Core content remains intact
    assert.ok(applied.optimizedPrompt.includes('Nexa Order Portal'));
    assert.ok(applied.optimizedPrompt.includes('Real-time order status timeline and exception alerts'));
    assert.ok(applied.optimizedPrompt.includes('Users can view all 5 fulfillment stages'));
  });
});
