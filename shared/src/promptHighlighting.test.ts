import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PROMPT_EDITOR_PREFERENCES,
  DEFAULT_PROMPT_THEMES,
  SEMANTIC_CATEGORIES,
  SEMANTIC_GROUPS,
  computePromptInsights,
  getSemanticCategoryAtCursor,
  normalizePromptEditorPreferences,
  parsePromptDocument,
  resolveEffectivePromptTheme,
  resolveSectionCategory,
  tokenizeCodeLine,
  validateColorContrastOnTheme,
} from './index.js';

describe('GPS-UI-001 Semantic Prompt Highlighting & Glider Midnight Theme', () => {
  it('configures Glider Midnight as default theme with exact design tokens and 7 semantic groups', () => {
    assert.equal(DEFAULT_PROMPT_EDITOR_PREFERENCES.themeId, 'glider_midnight');
    const midnight = DEFAULT_PROMPT_THEMES.glider_midnight;
    assert.equal(midnight.colors.editorBackground, '#0F172A');
    assert.equal(midnight.colors.defaultText, '#E2E8F0');
    assert.equal(midnight.colors.sectionHeading, '#C084FC');
    assert.equal(midnight.colors.instructions, '#67E8F9');
    assert.equal(midnight.colors.generatedIndicator, '#4ADE80');
    assert.equal(midnight.colors.editorBorder, '#334155');
    assert.equal(midnight.colors.activeLineBackground, '#1E293B');
    assert.equal(midnight.colors.cursor, '#22D3EE');
    assert.equal(midnight.colors.lineNumbers, '#94A3B8');
    assert.equal(midnight.colors.legendBackground, '#111827');

    assert.equal(SEMANTIC_GROUPS.length, 7);
    assert.ok(SEMANTIC_CATEGORIES.length >= 50);

    // Every registered category has valid hex colors and passes AA contrast on High Contrast Dark
    const hcDark = DEFAULT_PROMPT_THEMES.high_contrast_dark;
    for (const cat of SEMANTIC_CATEGORIES) {
      assert.match(cat.darkColor, /^#[0-9A-F]{6}$/i);
      assert.match(cat.lightColor, /^#[0-9A-F]{6}$/i);
      const check = validateColorContrastOnTheme(hcDark.categoryColors[cat.id], hcDark);
      assert.ok(check.passesAA, `Category ${cat.id} should pass WCAG AA on High Contrast Dark (got ${check.ratioOnDefault}:1)`);
    }
  });

  it('resolves section aliases accurately across technology, database, and architecture headings', () => {
    assert.equal(resolveSectionCategory('## Tech Stack'), 'technology_stack');
    assert.equal(resolveSectionCategory('## Technology Stack'), 'technology_stack');
    assert.equal(resolveSectionCategory('## Technical Stack'), 'technology_stack');
    assert.equal(resolveSectionCategory('## DB'), 'database');
    assert.equal(resolveSectionCategory('## Database Design'), 'database');
    assert.equal(resolveSectionCategory('## Database Schema'), 'database_schema');
    assert.equal(resolveSectionCategory('## Solution Architecture'), 'architecture');
    assert.equal(resolveSectionCategory('## Architecture Pattern'), 'architecture');
  });

  it('parses semantic sections, inline identifiers, fenced code blocks, and preserves original prompt text byte-for-byte', () => {
    const prompt = [
      '# Billing Service Modernization',
      '',
      '## 1. Tech Stack',
      'Use React 19, Express, TypeScript v5.7.3, and MongoDB.',
      'Environment: MONGODB_URI and AUTH_SECRET.',
      '',
      '## 2. Solution Architecture',
      'Apply SOLID and DRY principles under src/services/billingService.ts.',
      'POST /api/projects/:id/workflow MUST validate sessions and NEVER leak secrets.',
      'Target placeholder: {{ProjectName}}.',
      '',
      '```sql',
      '## This heading inside SQL code block must not create a section',
      'SELECT id FROM project_workspaces WHERE id = 1;',
      '```',
      '',
      '## 3. Acceptance Criteria',
      '- [x] Completed unit test suite',
      '- [ ] TODO run verification pass',
    ].join('\n');

    const doc = parsePromptDocument(prompt, {
      expectedRequiredSections: ['architecture', 'acceptance_criteria', 'security'],
      isSynthesizedFromMetadata: false,
    });

    // Byte-for-byte preservation of original prompt text
    assert.equal(doc.lines.map((l) => l.raw).join('\n'), prompt);

    // Must not classify generated_content without explicit metadata flag
    assert.equal(doc.occurrencesByCategory.generated_content?.length || 0, 0);

    // Fenced code block takes precedence over section detection
    assert.equal(doc.sections.length, 4);
    assert.ok(!doc.sections.some((s) => s.title.includes('SQL code block')));

    // Semantic tokens recognized
    assert.ok((doc.occurrencesByCategory.technology_stack?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.architecture?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.frameworks?.length || 0) >= 2);
    assert.ok((doc.occurrencesByCategory.environment_variables?.length || 0) >= 2);
    assert.ok((doc.occurrencesByCategory.api_specifications?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.required_must?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.restricted_never?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.placeholders?.length || 0) >= 1);
    assert.ok((doc.occurrencesByCategory.directory_paths?.length || 0) >= 1);

    // Cursor category lookup
    const headingCat = getSemanticCategoryAtCursor(doc, 3, 5);
    assert.equal(headingCat, 'technology_stack');

    // Insights & missing required sections
    const insights = computePromptInsights(prompt, doc, ['architecture', 'acceptance_criteria', 'security']);
    assert.equal(insights.isEstimated, true);
    assert.ok(insights.totalEstimatedTokens > 0);
    assert.deepEqual(insights.missingRequiredSections, ['Security']);
    assert.ok(insights.unresolvedPlaceholders.includes('{{ProjectName}}'));

    // Language tokenizer works across supported languages
    const csTokens = tokenizeCodeLine('public async Task<string> Run() => "ok";', 'csharp');
    assert.ok(csTokens.some((t) => t.role === 'keyword' && t.text === 'async'));
    assert.ok(csTokens.some((t) => t.role === 'string' && t.text === '"ok"'));
    const psTokens = tokenizeCodeLine('Get-ChildItem -Path "C:\\Work"', 'powershell');
    assert.ok(psTokens.some((t) => t.role === 'keyword' && t.text === 'Get-ChildItem'));
    const dockerTokens = tokenizeCodeLine('FROM node:22-alpine AS builder', 'dockerfile');
    assert.ok(dockerTokens.some((t) => t.role === 'keyword' && t.text === 'FROM'));
  });

  it('normalizes user preferences and resolves AAA contrast theme overrides safely', () => {
    const norm = normalizePromptEditorPreferences({
      themeId: 'custom',
      fontSize: 16,
      navigatorWidth: 340,
      customColors: {
        architecture: '#ff00aa',
        invalid_cat: '#123456',
        database: 'not-a-hex',
      },
      aaaContrastMode: true,
    });

    assert.equal(norm.fontSize, 16);
    assert.equal(norm.navigatorWidth, 340);
    assert.equal(norm.customColors.architecture, '#FF00AA');
    assert.equal(norm.customColors.invalid_cat, undefined);
    assert.equal(norm.customColors.database, undefined);

    const resolved = resolveEffectivePromptTheme(norm);
    assert.equal(resolved.id, 'high_contrast_dark');
    assert.equal(resolved.categoryColors.architecture, '#FF00AA');
  });
});
