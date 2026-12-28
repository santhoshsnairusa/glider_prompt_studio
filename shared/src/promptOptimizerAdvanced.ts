import { redactSensitiveData, scanTextForSensitiveData } from './dataSafety.js';
import { applyTokenOptimizations } from './tokenOptimizer.js';
import type {
  OptimizationStrategy,
  PromptDiffLine,
  PromptIssueCategory,
  PromptSectionTokenBreakdown,
  StandaloneOptimizationSuggestion,
  StandalonePromptAnalysisReport,
  TargetAiModelId,
  TargetAiModelProfile,
} from './types.js';

export const TARGET_AI_MODELS: readonly TargetAiModelProfile[] = [
  {
    id: 'gpt-4o',
    label: 'GPT-4o (OpenAI)',
    provider: 'OpenAI',
    tokenizerName: 'o200k_base (calibrated estimate)',
    charsPerToken: 4.0,
    inputPricePer1M: 2.5,
    contextWindow: 128_000,
    isExactTokenizer: false,
  },
  {
    id: 'gpt-4.1',
    label: 'GPT-4.1 (OpenAI)',
    provider: 'OpenAI',
    tokenizerName: 'o200k_base (calibrated estimate)',
    charsPerToken: 4.0,
    inputPricePer1M: 2.0,
    contextWindow: 1_000_000,
    isExactTokenizer: false,
  },
  {
    id: 'claude-3.7-sonnet',
    label: 'Claude 3.7 Sonnet (Anthropic)',
    provider: 'Anthropic',
    tokenizerName: 'Claude BPE (calibrated estimate)',
    charsPerToken: 3.75,
    inputPricePer1M: 3.0,
    contextWindow: 200_000,
    isExactTokenizer: false,
  },
  {
    id: 'claude-3.5-haiku',
    label: 'Claude 3.5 Haiku (Anthropic)',
    provider: 'Anthropic',
    tokenizerName: 'Claude BPE (calibrated estimate)',
    charsPerToken: 3.75,
    inputPricePer1M: 0.8,
    contextWindow: 200_000,
    isExactTokenizer: false,
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro (Google)',
    provider: 'Google',
    tokenizerName: 'SentencePiece (calibrated estimate)',
    charsPerToken: 4.1,
    inputPricePer1M: 1.25,
    contextWindow: 1_000_000,
    isExactTokenizer: false,
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash (Google)',
    provider: 'Google',
    tokenizerName: 'SentencePiece (calibrated estimate)',
    charsPerToken: 4.1,
    inputPricePer1M: 0.15,
    contextWindow: 1_000_000,
    isExactTokenizer: false,
  },
  {
    id: 'deepseek-v3',
    label: 'DeepSeek V3 / R1',
    provider: 'DeepSeek',
    tokenizerName: 'DeepSeek BPE (calibrated estimate)',
    charsPerToken: 3.9,
    inputPricePer1M: 0.27,
    contextWindow: 128_000,
    isExactTokenizer: false,
  },
  {
    id: 'generic-llm',
    label: 'Generic / Local LLM',
    provider: 'Self-Hosted / Local',
    tokenizerName: 'Heuristic word/char estimate',
    charsPerToken: 4.0,
    inputPricePer1M: null,
    contextWindow: 32_000,
    isExactTokenizer: false,
  },
] as const;

export function getTargetAiModel(modelId?: TargetAiModelId | string): TargetAiModelProfile {
  return TARGET_AI_MODELS.find((m) => m.id === modelId) || TARGET_AI_MODELS[0];
}

export function estimateTokensForModel(text: string, modelId: TargetAiModelId = 'gpt-4o'): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const model = getTargetAiModel(modelId);
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const charBased = Math.ceil(trimmed.length / model.charsPerToken);
  const wordBased = Math.ceil(words * 1.32);
  // Blend character and word heuristics to handle both prose and code/JSON accurately
  return Math.max(1, Math.round(charBased * 0.65 + wordBased * 0.35));
}

export function estimatePromptCostUsd(tokens: number, model: TargetAiModelProfile): number | null {
  if (model.inputPricePer1M === null) return null;
  return Number(((tokens / 1_000_000) * model.inputPricePer1M).toFixed(6));
}

/**
 * Splits a prompt into logical sections (by Markdown headings or paragraph blocks)
 * and calculates per-section token counts and percentage distribution.
 */
export function analyzePromptSections(
  text: string,
  modelId: TargetAiModelId = 'gpt-4o',
): PromptSectionTokenBreakdown[] {
  if (!text.trim()) return [];
  const lines = text.split(/\r?\n/);
  const rawSections: { title: string; lines: string[]; startLine: number; endLine: number }[] = [];

  const hasHeadings = lines.some((l) => /^#{1,4}\s+\S/.test(l.trim()));

  if (hasHeadings) {
    let currentTitle = 'Preamble / Intro';
    let currentLines: string[] = [];
    let startLine = 1;

    lines.forEach((line, idx) => {
      const lineNum = idx + 1;
      const headingMatch = line.trim().match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        if (currentLines.join('\n').trim()) {
          rawSections.push({
            title: currentTitle,
            lines: currentLines,
            startLine,
            endLine: lineNum - 1,
          });
        }
        currentTitle = headingMatch[1].trim();
        currentLines = [line];
        startLine = lineNum;
      } else {
        currentLines.push(line);
      }
    });

    if (currentLines.join('\n').trim()) {
      rawSections.push({
        title: currentTitle,
        lines: currentLines,
        startLine,
        endLine: lines.length,
      });
    }
  } else {
    // Group by blank-line separated paragraphs
    let currentLines: string[] = [];
    let startLine = 1;
    let partIdx = 1;

    lines.forEach((line, idx) => {
      const lineNum = idx + 1;
      if (!line.trim()) {
        if (currentLines.join('\n').trim()) {
          const preview = currentLines[0].trim().slice(0, 42);
          rawSections.push({
            title: preview.length < currentLines[0].trim().length ? `${preview}…` : preview || `Block ${partIdx}`,
            lines: currentLines,
            startLine,
            endLine: lineNum - 1,
          });
          partIdx += 1;
          currentLines = [];
        }
        startLine = lineNum + 1;
      } else {
        if (currentLines.length === 0) startLine = lineNum;
        currentLines.push(line);
      }
    });

    if (currentLines.join('\n').trim()) {
      const preview = currentLines[0].trim().slice(0, 42);
      rawSections.push({
        title: preview.length < currentLines[0].trim().length ? `${preview}…` : preview || `Block ${partIdx}`,
        lines: currentLines,
        startLine,
        endLine: lines.length,
      });
    }
  }

  const totalTokens = rawSections.reduce(
    (sum, sec) => sum + estimateTokensForModel(sec.lines.join('\n'), modelId),
    0,
  );

  return rawSections.map((sec, idx) => {
    const joined = sec.lines.join('\n');
    const tokens = estimateTokensForModel(joined, modelId);
    return {
      id: `sec-${idx + 1}`,
      title: sec.title,
      tokens,
      characters: joined.length,
      lines: sec.lines.length,
      percentage: totalTokens > 0 ? Number(((tokens / totalTokens) * 100).toFixed(1)) : 0,
      startLine: sec.startLine,
      endLine: sec.endLine,
    };
  });
}

// =============================================================================
// Pure, Static Prompt Transformation Rules (Never Executes Prompt Instructions)
// =============================================================================

interface StandaloneRule {
  id: string;
  category: PromptIssueCategory;
  title: string;
  reason: string;
  risk: 'safe' | 'review';
  strategies: OptimizationStrategy[];
  transform: (text: string) => string;
}

const CONVERSATIONAL_INTROS = [
  /^(?:hi|hello|hey)(?:\s+there)?[!,.\s]*(?:claude|chatgpt|gemini|ai|assistant)?[!,.\s]*\n+/i,
  /^(?:i\s+(?:want|would\s+like|need)\s+you\s+to\s+act\s+as\s+an?\s+(?:expert|senior|world-class)\s+[^\n.]+\.?\s*\n*)/i,
  /^(?:can\s+you\s+please\s+help\s+me\s+(?:with\s+|to\s+)?)/i,
  /^(?:could\s+you\s+please\s+)/i,
  /\n+(?:thanks?\s+(?:so\s+much|a\s+lot|in\s+advance)?[!. ]*|thank\s+you(?:\s+very\s+much)?[!. ]*|let\s+me\s+know\s+if\s+you\s+have\s+any\s+questions[!. ]*)$/i,
];

function stripConversationalWrapper(text: string): string {
  let out = text;
  for (const pattern of CONVERSATIONAL_INTROS) {
    out = out.replace(pattern, '');
  }
  return out.trim() ? out.trim() + '\n' : text;
}

function stripDecorativeMarkdownEmphasis(text: string): string {
  // Remove bold/italic wrappers on prose lines while keeping code spans and headings intact
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (line.trim().startsWith('#') || line.trim().startsWith('```')) return line;
      return line.replace(/\*\*([A-Za-z0-9 ,./()-]{2,48})\*\*/g, '$1');
    })
    .join('\n');
}

function compressVerboseBullets(text: string): string {
  return text
    .replace(/\bYou should (?:also )?(?:make sure to )?/gi, '')
    .replace(/\bYou must always remember to /gi, 'Must ')
    .replace(/\bIt would be (?:great|nice|helpful) if you could /gi, '')
    .replace(/\bMake sure that the (?:code|implementation|solution) /gi, 'Ensure ')
    .replace(/\bBe sure to /gi, '')
    .replace(/\bAdditionally,\s*/gi, '')
    .replace(/\bFurthermore,\s*/gi, '')
    .replace(/\bMoreover,\s*/gi, '')
    .replace(/[ \t]{2,}/g, ' ');
}

function trimOptionalBackgroundBlocks(text: string): string {
  // Aggressive: trim optional Background / Notes / Git boilerplate sections when prompt is long
  if (text.length < 400) return text;
  const optionalRegex =
    /\n+##\s+(?:Background(?:\s+Context)?|Additional\s+Notes|Nice\s+to\s+Have|5\.\s+Git\s+&\s+Branching\s+Conventions)\s*\n[\s\S]*?(?=\n##\s+|$)/gi;
  const next = text.replace(optionalRegex, '\n').replace(/\n{3,}/g, '\n\n');
  return next.trim() ? next.trim() + '\n' : text;
}

const STANDALONE_RULES: readonly StandaloneRule[] = [
  {
    id: 'redact_sensitive_data',
    category: 'sensitive_data',
    title: 'Redact detected secrets, keys, credentials, or PII (Data Safety Shield)',
    reason: 'Replaces sensitive tokens, credentials, and personal paths with safe placeholders before sending to any external AI model.',
    risk: 'safe',
    strategies: ['conservative', 'balanced', 'aggressive'],
    transform: (text) => redactSensitiveData(text).redactedText,
  },
  {
    id: 'deduplicate_lines',
    category: 'redundancy',
    title: 'Remove duplicate lines and repeated instructions',
    reason: 'Eliminates duplicated sentences, bullets, and criteria that waste input tokens without adding information.',
    risk: 'safe',
    strategies: ['conservative', 'balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['deduplicate_lines']).optimizedPrompt,
  },
  {
    id: 'compact_whitespace',
    category: 'token_reduction',
    title: 'Normalize excess whitespace, blank lines, and decorative dividers',
    reason: 'Removes trailing spaces, multiple consecutive blank lines, and redundant horizontal rules.',
    risk: 'safe',
    strategies: ['conservative', 'balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['compact_whitespace']).optimizedPrompt,
  },
  {
    id: 'remove_filler_phrases',
    category: 'unnecessary_context',
    title: 'Strip conversational filler and verbose transitions',
    reason: 'Replaces padded phrasing ("Please make sure to", "In order to", "Due to the fact that") with concise imperative language.',
    risk: 'safe',
    strategies: ['conservative', 'balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['remove_filler_phrases']).optimizedPrompt,
  },
  {
    id: 'strip_conversational_wrapper',
    category: 'unnecessary_context',
    title: 'Remove conversational greetings, persona fluff, and sign-offs',
    reason: 'Trims non-instructional intros ("Hello AI...", "Can you please help me...") and sign-offs ("Thanks in advance!") that consume tokens.',
    risk: 'safe',
    strategies: ['balanced', 'aggressive'],
    transform: stripConversationalWrapper,
  },
  {
    id: 'terse_context_bullets',
    category: 'token_reduction',
    title: 'Condense multi-line metadata specs into pipe-separated lines',
    reason: 'Compacts repetitive key-value bullet blocks into single structured lines that LLMs parse accurately in fewer tokens.',
    risk: 'safe',
    strategies: ['balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['terse_context_bullets']).optimizedPrompt,
  },
  {
    id: 'compact_folder_tree',
    category: 'token_reduction',
    title: 'Compact verbose folder tree listings into grouped inline paths',
    reason: 'Preserves every folder and file path while removing repetitive markdown bullet formatting.',
    risk: 'safe',
    strategies: ['balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['compact_folder_tree']).optimizedPrompt,
  },
  {
    id: 'compact_verification',
    category: 'token_reduction',
    title: 'Tighten verification boilerplate into a concise directive',
    reason: 'Replaces multi-sentence verification boilerplate with a crisp single-line build/test check.',
    risk: 'safe',
    strategies: ['balanced', 'aggressive'],
    transform: (text) => applyTokenOptimizations(text, ['compact_verification']).optimizedPrompt,
  },
  {
    id: 'compress_verbose_bullets',
    category: 'token_reduction',
    title: 'Compress modal verbs and transitional lead-ins',
    reason: 'Tightens phrases like "You should also make sure to", "Additionally,", and "It would be helpful if you could".',
    risk: 'review',
    strategies: ['aggressive'],
    transform: compressVerboseBullets,
  },
  {
    id: 'strip_decorative_markdown',
    category: 'token_reduction',
    title: 'Remove decorative bold emphasis wrappers on body text',
    reason: 'Drops redundant **bold** markers on body phrases to save formatting tokens while preserving headings and code blocks.',
    risk: 'review',
    strategies: ['aggressive'],
    transform: stripDecorativeMarkdownEmphasis,
  },
  {
    id: 'trim_optional_sections',
    category: 'unnecessary_context',
    title: 'Trim optional Background / Additional Notes / Git convention sections',
    reason: 'Removes secondary context blocks to maximize token reduction; review before applying if those details are required.',
    risk: 'review',
    strategies: ['aggressive'],
    transform: trimOptionalBackgroundBlocks,
  },
];

// =============================================================================
// Quality Diagnostics (Ambiguity, Conflicts, Missing Requirements)
// =============================================================================

const AMBIGUOUS_TERMS = [
  'fast',
  'quickly',
  'good',
  'nice',
  'clean',
  'better',
  'modern',
  'user-friendly',
  'scalable',
  'properly',
  'appropriately',
  'as needed',
  'somehow',
  'etc.',
  'and so on',
  'stuff',
  'things',
];

const CONFLICT_PAIRS: { label: string; a: RegExp; b: RegExp; reason: string }[] = [
  {
    label: 'Concise vs. exhaustive detail conflict',
    a: /\b(be\s+(?:very\s+)?(?:brief|concise|short)|keep\s+it\s+short|one-sentence)\b/i,
    b: /\b(exhaustive|in\s+full\s+detail|explain\s+every(?:thing|\s+single\s+step)|comprehensive\s+essay)\b/i,
    reason: 'Prompt simultaneously asks for brevity and exhaustive detail; pick one target length or split into summary + appendix.',
  },
  {
    label: 'Read-only vs. code modification conflict',
    a: /\b(do\s+not\s+(?:modify|change|edit)\s+(?:existing\s+)?(?:code|files)|read-only)\b/i,
    b: /\b(refactor\s+the\s+(?:codebase|project)|rewrite\s+existing|update\s+all\s+files)\b/i,
    reason: 'Prompt mixes read-only constraints with instructions to modify or refactor existing files.',
  },
  {
    label: 'No dependencies vs. install packages conflict',
    a: /\b(no\s+external\s+(?:dependencies|libraries|packages)|zero\s+dependencies|vanilla\s+only)\b/i,
    b: /\b(npm\s+install|pip\s+install|add\s+package|install\s+the\s+library)\b/i,
    reason: 'Prompt restricts external dependencies while also instructing to install packages.',
  },
  {
    label: 'JSON-only vs. prose explanation conflict',
    a: /\b(return\s+only\s+(?:valid\s+)?json|json\s+only|no\s+markdown|no\s+explanation)\b/i,
    b: /\b(explain\s+your\s+reasoning|walk\s+me\s+through|include\s+detailed\s+commentary)\b/i,
    reason: 'Prompt requests strict JSON-only output alongside narrative explanations; embed explanations in a JSON field instead.',
  },
];

function detectDiagnosticIssues(text: string): StandaloneOptimizationSuggestion[] {
  const diagnostics: StandaloneOptimizationSuggestion[] = [];
  const lower = text.toLowerCase();

  // 1. Ambiguity check
  const foundAmbiguous = AMBIGUOUS_TERMS.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}`, 'i').test(text);
  });
  if (foundAmbiguous.length >= 2) {
    diagnostics.push({
      id: 'diag_ambiguity',
      category: 'ambiguity',
      title: `Clarify ${foundAmbiguous.length} ambiguous qualifier(s)`,
      reason:
        'Vague terms leave the AI guessing. Replace subjective words with measurable criteria (e.g., latency thresholds, specific error codes, or exact UI states).',
      impact: 'medium',
      risk: 'review',
      estimatedSavings: 0,
      strategies: [],
      autoTransformable: false,
      evidence: `Found: ${foundAmbiguous.slice(0, 6).join(', ')}`,
    });
  }

  // 2. Conflicting instructions check
  CONFLICT_PAIRS.forEach((pair, idx) => {
    if (pair.a.test(text) && pair.b.test(text)) {
      diagnostics.push({
        id: `diag_conflict_${idx + 1}`,
        category: 'conflicting_instructions',
        title: `Resolve conflict: ${pair.label}`,
        reason: pair.reason,
        impact: 'high',
        risk: 'review',
        estimatedSavings: 0,
        strategies: [],
        autoTransformable: false,
      });
    }
  });

  // 3. Missing requirements check (for task/engineering prompts >= 20 words)
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount >= 18) {
    const missingItems: string[] = [];
    if (!/\b(output|format|return|respond\s+with|json|markdown|table|code|diff|file)\b/i.test(lower)) {
      missingItems.push('expected output format');
    }
    if (!/\b(test|verify|acceptance|criteria|edge\s+case|error\s+handling|validate)\b/i.test(lower)) {
      missingItems.push('acceptance criteria or verification check');
    }
    if (!/\b(constraint|do\s+not|must\s+not|limit|avoid|scope|non-goal)\b/i.test(lower)) {
      missingItems.push('explicit constraints or scope boundaries');
    }
    if (missingItems.length > 0) {
      diagnostics.push({
        id: 'diag_missing_requirements',
        category: 'missing_requirements',
        title: 'Consider specifying missing prompt requirements',
        reason: `Adding ${missingItems.join(', ')} reduces back-and-forth retries and improves first-pass accuracy.`,
        impact: 'medium',
        risk: 'review',
        estimatedSavings: 0,
        strategies: [],
        autoTransformable: false,
        evidence: `Missing: ${missingItems.join(' • ')}`,
      });
    }
  }

  return diagnostics;
}

function classifyImpact(savings: number, originalTokens: number): 'high' | 'medium' | 'low' {
  const ratio = originalTokens > 0 ? savings / originalTokens : 0;
  if (savings >= 35 || ratio >= 0.09) return 'high';
  if (savings >= 10 || ratio >= 0.03) return 'medium';
  return 'low';
}

export function getDefaultSelectedSuggestionIds(
  suggestions: StandaloneOptimizationSuggestion[],
  strategy: OptimizationStrategy,
): string[] {
  return suggestions
    .filter((s) => s.autoTransformable && s.strategies.includes(strategy))
    .map((s) => s.id);
}

/**
 * Pure static analysis of an untrusted prompt — never executes prompt instructions.
 */
export function analyzeStandalonePrompt(
  promptText: string,
  options: {
    strategy?: OptimizationStrategy;
    modelId?: TargetAiModelId;
  } = {},
): StandalonePromptAnalysisReport {
  const strategy = options.strategy || 'balanced';
  const model = getTargetAiModel(options.modelId);
  const originalTokens = estimateTokensForModel(promptText, model.id);
  const safetyReport = scanTextForSensitiveData(promptText);
  const sections = analyzePromptSections(promptText, model.id);

  if (!promptText.trim() || originalTokens === 0) {
    return {
      model,
      strategy,
      isEstimated: !model.isExactTokenizer,
      originalTokens: 0,
      optimizedTokens: 0,
      tokensSaved: 0,
      reductionPct: 0,
      estimatedCostOriginalUsd: estimatePromptCostUsd(0, model),
      estimatedCostOptimizedUsd: estimatePromptCostUsd(0, model),
      estimatedCostSavingsUsd: estimatePromptCostUsd(0, model),
      estimatedCostSavingsPer1kRunsUsd: estimatePromptCostUsd(0, model),
      efficiencyGrade: 'A',
      sections: [],
      suggestions: [],
      safetyReport,
    };
  }

  const suggestions: StandaloneOptimizationSuggestion[] = [];

  for (const rule of STANDALONE_RULES) {
    if (rule.id === 'redact_sensitive_data') {
      if (safetyReport.findings.length === 0) continue;
      const transformed = rule.transform(promptText);
      const afterTokens = estimateTokensForModel(transformed, model.id);
      const savings = Math.max(0, originalTokens - afterTokens);
      suggestions.push({
        id: rule.id,
        category: rule.category,
        title: `${rule.title} (${safetyReport.findings.length} finding${safetyReport.findings.length === 1 ? '' : 's'})`,
        reason: rule.reason,
        impact: 'high',
        risk: 'safe',
        estimatedSavings: savings,
        strategies: rule.strategies,
        autoTransformable: true,
        evidence: safetyReport.findings
          .slice(0, 3)
          .map((f) => `${f.label} (line ${f.line})`)
          .join(' • '),
      });
      continue;
    }

    const transformed = rule.transform(promptText);
    if (transformed === promptText) continue;
    const afterTokens = estimateTokensForModel(transformed, model.id);
    const savings = Math.max(0, originalTokens - afterTokens);
    if (savings >= 1 || transformed.length + 8 < promptText.length) {
      suggestions.push({
        id: rule.id,
        category: rule.category,
        title: rule.title,
        reason: rule.reason,
        impact: classifyImpact(savings, originalTokens),
        risk: rule.risk,
        estimatedSavings: savings,
        strategies: rule.strategies,
        autoTransformable: true,
      });
    }
  }

  suggestions.push(...detectDiagnosticIssues(promptText));

  // Sort: sensitive data first, then conflicts, then highest token savings
  suggestions.sort((a, b) => {
    const priority = (c: PromptIssueCategory) =>
      c === 'sensitive_data' ? 0 : c === 'conflicting_instructions' ? 1 : 2;
    const diff = priority(a.category) - priority(b.category);
    if (diff !== 0) return diff;
    return b.estimatedSavings - a.estimatedSavings;
  });

  const defaultIds = getDefaultSelectedSuggestionIds(suggestions, strategy);
  const applied = applyStandaloneOptimizations(promptText, defaultIds, { modelId: model.id });

  const efficiencyGrade: StandalonePromptAnalysisReport['efficiencyGrade'] =
    applied.reductionPct >= 22
      ? 'D'
      : applied.reductionPct >= 12
        ? 'C'
        : applied.reductionPct >= 5
          ? 'B'
          : 'A';

  return {
    model,
    strategy,
    isEstimated: !model.isExactTokenizer,
    originalTokens,
    optimizedTokens: applied.optimizedTokens,
    tokensSaved: applied.tokensSaved,
    reductionPct: applied.reductionPct,
    estimatedCostOriginalUsd: applied.estimatedCostOriginalUsd,
    estimatedCostOptimizedUsd: applied.estimatedCostOptimizedUsd,
    estimatedCostSavingsUsd: applied.estimatedCostSavingsUsd,
    estimatedCostSavingsPer1kRunsUsd:
      applied.estimatedCostSavingsUsd !== null
        ? Number((applied.estimatedCostSavingsUsd * 1000).toFixed(4))
        : null,
    efficiencyGrade,
    sections,
    suggestions,
    safetyReport,
  };
}

/**
 * Applies selected suggestions to a copy of the prompt, always leaving the
 * original prompt untouched and returning exact before/after metrics.
 */
export function applyStandaloneOptimizations(
  originalPrompt: string,
  selectedSuggestionIds: string[],
  options: { modelId?: TargetAiModelId } = {},
): {
  originalPrompt: string;
  optimizedPrompt: string;
  originalTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  reductionPct: number;
  estimatedCostOriginalUsd: number | null;
  estimatedCostOptimizedUsd: number | null;
  estimatedCostSavingsUsd: number | null;
  estimatedCostSavingsPer1kRunsUsd: number | null;
  appliedIds: string[];
} {
  const model = getTargetAiModel(options.modelId);
  const originalTokens = estimateTokensForModel(originalPrompt, model.id);
  const costOrig = estimatePromptCostUsd(originalTokens, model);

  if (!originalPrompt.trim() || selectedSuggestionIds.length === 0) {
    return {
      originalPrompt,
      optimizedPrompt: originalPrompt,
      originalTokens,
      optimizedTokens: originalTokens,
      tokensSaved: 0,
      reductionPct: 0,
      estimatedCostOriginalUsd: costOrig,
      estimatedCostOptimizedUsd: costOrig,
      estimatedCostSavingsUsd: costOrig !== null ? 0 : null,
      estimatedCostSavingsPer1kRunsUsd: costOrig !== null ? 0 : null,
      appliedIds: [],
    };
  }

  const selected = new Set(selectedSuggestionIds);
  let working = originalPrompt;
  const appliedIds: string[] = [];

  for (const rule of STANDALONE_RULES) {
    if (!selected.has(rule.id)) continue;
    const next = rule.transform(working);
    if (next !== working) {
      working = next;
      appliedIds.push(rule.id);
    }
  }

  if (appliedIds.length > 0) {
    working = working.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  const optimizedTokens = estimateTokensForModel(working, model.id);
  const tokensSaved = Math.max(0, originalTokens - optimizedTokens);
  const reductionPct = originalTokens > 0 ? Number(((tokensSaved / originalTokens) * 100).toFixed(1)) : 0;
  const costOpt = estimatePromptCostUsd(optimizedTokens, model);
  const costSaved =
    costOrig !== null && costOpt !== null ? Number(Math.max(0, costOrig - costOpt).toFixed(6)) : null;

  return {
    originalPrompt,
    optimizedPrompt: working,
    originalTokens,
    optimizedTokens,
    tokensSaved,
    reductionPct,
    estimatedCostOriginalUsd: costOrig,
    estimatedCostOptimizedUsd: costOpt,
    estimatedCostSavingsUsd: costSaved,
    estimatedCostSavingsPer1kRunsUsd: costSaved !== null ? Number((costSaved * 1000).toFixed(4)) : null,
    appliedIds,
  };
}

/**
 * Lightweight line-level LCS diff between original and optimized prompts for visual comparison.
 */
export function computePromptLineDiff(originalText: string, optimizedText: string): PromptDiffLine[] {
  const a = originalText.split(/\r?\n/);
  const b = optimizedText.split(/\r?\n/);

  // Guard against huge quadratic DP tables on very large prompts
  if (a.length * b.length > 250_000) {
    const bSet = new Set(b);
    const aSet = new Set(a);
    const result: PromptDiffLine[] = [];
    for (const line of a) {
      result.push({ kind: bSet.has(line) ? 'unchanged' : 'removed', text: line });
    }
    for (const line of b) {
      if (!aSet.has(line)) result.push({ kind: 'added', text: line });
    }
    return result;
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const diff: PromptDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ kind: 'unchanged', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ kind: 'removed', text: a[i] });
      i += 1;
    } else {
      diff.push({ kind: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    diff.push({ kind: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    diff.push({ kind: 'added', text: b[j] });
    j += 1;
  }
  return diff;
}
