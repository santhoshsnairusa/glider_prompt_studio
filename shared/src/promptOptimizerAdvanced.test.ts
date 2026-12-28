import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePromptSections,
  analyzeStandalonePrompt,
  applyStandaloneOptimizations,
  computePromptLineDiff,
  getDefaultSelectedSuggestionIds,
} from './promptOptimizerAdvanced.js';

const SAMPLE_PROMPT = [
  'Hello AI, can you please help me with this task?',
  '',
  '## 1. Project Context',
  '- **Name**: Billing Portal',
  '- **Goal**: Make it fast, nice, modern, and handle things properly.',
  '- **Secret**: API_KEY=sk-proj-1234567890abcdefghijklmnop',
  '',
  '## 2. Requirements',
  '- Please make sure to keep it short and be very brief.',
  '- Please make sure to explain every single step in full detail.',
  '- Please make sure to explain every single step in full detail.',
  '- In order to succeed, kindly utilize strict TypeScript types.',
  '',
  '## Background Context',
  'At the end of the day, this is optional extra background context that can be trimmed aggressively if needed to save tokens on repeated runs across our engineering team.',
  '',
  'Thanks so much in advance!',
].join('\n');

describe('Standalone Prompt Optimizer & Token Analysis', () => {
  it('analyzes redundancy, ambiguity, conflicts, sensitive data, section distribution, and cost estimates', () => {
    const report = analyzeStandalonePrompt(SAMPLE_PROMPT, {
      strategy: 'balanced',
      modelId: 'gpt-4o',
    });

    assert.equal(report.isEstimated, true);
    assert.ok(report.originalTokens > 50);
    assert.ok(report.optimizedTokens < report.originalTokens);
    assert.ok(report.tokensSaved > 0);
    assert.ok(report.reductionPct > 0);
    assert.ok(report.estimatedCostSavingsUsd !== null && report.estimatedCostSavingsUsd >= 0);

    // Section token breakdown
    assert.ok(report.sections.length >= 3);
    const pctSum = report.sections.reduce((acc, s) => acc + s.percentage, 0);
    assert.ok(pctSum >= 98 && pctSum <= 102);

    // Issue categories detected
    const categories = new Set(report.suggestions.map((s) => s.category));
    assert.ok(categories.has('sensitive_data'), 'must detect sensitive API key');
    assert.ok(categories.has('conflicting_instructions'), 'must detect brief vs full detail conflict');
    assert.ok(categories.has('ambiguity'), 'must detect vague qualifiers');
    assert.ok(categories.has('redundancy'), 'must detect duplicate lines');
    assert.ok(categories.has('unnecessary_context'), 'must detect filler/wrapper');
  });

  it('produces increasing token savings from conservative to aggressive while preserving original prompt immutably', () => {
    const conservative = analyzeStandalonePrompt(SAMPLE_PROMPT, { strategy: 'conservative', modelId: 'claude-3.7-sonnet' });
    const balanced = analyzeStandalonePrompt(SAMPLE_PROMPT, { strategy: 'balanced', modelId: 'claude-3.7-sonnet' });
    const aggressive = analyzeStandalonePrompt(SAMPLE_PROMPT, { strategy: 'aggressive', modelId: 'claude-3.7-sonnet' });

    assert.ok(conservative.tokensSaved >= 1);
    assert.ok(balanced.tokensSaved >= conservative.tokensSaved);
    assert.ok(aggressive.tokensSaved >= balanced.tokensSaved);

    const ids = getDefaultSelectedSuggestionIds(aggressive.suggestions, 'aggressive');
    const applied = applyStandaloneOptimizations(SAMPLE_PROMPT, ids, { modelId: 'claude-3.7-sonnet' });

    // Original prompt MUST remain untouched
    assert.equal(applied.originalPrompt, SAMPLE_PROMPT);
    assert.notEqual(applied.optimizedPrompt, SAMPLE_PROMPT);
    assert.ok(!applied.optimizedPrompt.includes('sk-proj-1234567890abcdefghijklmnop'), 'API key must be redacted');

    // Line diff detects changes cleanly
    const diff = computePromptLineDiff(SAMPLE_PROMPT, applied.optimizedPrompt);
    assert.ok(diff.some((d) => d.kind === 'removed'));
    assert.ok(diff.some((d) => d.kind === 'added'));
  });

  it('splits plain non-heading prompts into paragraph token sections cleanly', () => {
    const plain = 'First paragraph describing the checkout flow.\n\nSecond paragraph listing edge cases and error codes.';
    const sections = analyzePromptSections(plain, 'gemini-2.5-pro');
    assert.equal(sections.length, 2);
    assert.ok(sections[0].tokens > 0 && sections[1].tokens > 0);
  });
});
