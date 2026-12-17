import { estimateTokens } from './generators.js';
import type {
  TokenOptimizationReport,
  TokenOptimizationSuggestion,
  WorkflowState,
} from './types.js';

interface OptimizationRule {
  id: string;
  category: TokenOptimizationSuggestion['category'];
  title: string;
  reason: string;
  risk: 'safe' | 'review';
  recommended: boolean;
  transform: (text: string, workflow?: WorkflowState) => string;
}

const FILLER_PATTERNS: [RegExp, string][] = [
  [/\bPlease make sure (?:to |that )/gi, ''],
  [/\bPlease ensure (?:that )?/gi, 'Ensure '],
  [/\bMake sure (?:to |that )/gi, ''],
  [/\bIt is (?:very )?important (?:that you |to )/gi, ''],
  [/\bIn order to\b/gi, 'To'],
  [/\bFeel free to\b/gi, ''],
  [/\bKindly\s+/gi, ''],
  [/\bAs a reminder,\s*/gi, ''],
  [/\bPlease note that\s+/gi, 'Note: '],
  [/\bAt the end of the day,\s*/gi, ''],
  [/\bBasically,\s*/gi, ''],
  [/\bIn addition to this,\s*/gi, 'Also, '],
  [/\bFor the purpose of\b/gi, 'For'],
  [/\bDue to the fact that\b/gi, 'Because'],
  [/\bWith regards to\b/gi, 'Regarding'],
  [/\bTake into consideration\b/gi, 'Consider'],
  [/\bUtilize\b/g, 'Use'],
  [/\butilize\b/g, 'use'],
];

function compactWhitespace(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.replace(/[ \t]+$/g, '').replace(/[ \t]{2,}/g, ' '))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^---+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  );
}

function removeFillerPhrases(text: string): string {
  let result = text;
  for (const [pattern, replacement] of FILLER_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  // Clean up accidental double spaces or lowercase sentence starts after removals
  result = result.replace(/[ \t]{2,}/g, ' ').replace(/(^|\n)(- |\d+\. )([a-z])/g, (_, pre, bullet, ch) => {
    return `${pre}${bullet}${ch.toUpperCase()}`;
  });
  return result;
}

function compactFolderStructureSection(text: string): string {
  const sectionRegex = /(##\s+3\.\s+Target Workspace Structure\s*\n)([\s\S]*?)(?=\n##\s+|$)/;
  const match = text.match(sectionRegex);
  if (!match) return text;

  const heading = match[1];
  const body = match[2];
  const lines = body.split(/\r?\n/).filter((l) => l.trim());
  const paths: string[] = [];

  for (const line of lines) {
    const m = line.match(/`([^`]+)`/);
    if (m) {
      paths.push(m[1]);
    }
  }
  if (paths.length < 3) return text;

  // Group siblings cleanly by top-level directory
  const rootFiles: string[] = [];
  const groups = new Map<string, string[]>();

  for (const p of paths) {
    const clean = p.replace(/\/$/, '');
    const parts = clean.split('/');
    if (parts.length === 1) {
      rootFiles.push(p);
    } else {
      const top = parts[0];
      const rest = parts.slice(1).join('/') + (p.endsWith('/') ? '/' : '');
      const list = groups.get(top) || [];
      list.push(rest);
      groups.set(top, list);
    }
  }

  const compactLines: string[] = [];
  if (rootFiles.length > 0) {
    compactLines.push(`Root: ${rootFiles.map((f) => `\`${f}\``).join(', ')}`);
  }
  for (const [dir, children] of groups.entries()) {
    compactLines.push(`\`${dir}/\`: ${children.map((c) => `\`${c}\``).join(', ')}`);
  }

  return text.replace(sectionRegex, `${heading}${compactLines.join('\n')}\n`);
}

function compactContextAndStackSections(text: string): string {
  let out = text;

  // Compact Section 1: Project Context
  const s1Regex = /(##\s+1\.\s+Project Context\s*\n)([\s\S]*?)(?=\n##\s+|$)/;
  const s1 = out.match(s1Regex);
  if (s1) {
    const kvLines = s1[2]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('- **'));
    if (kvLines.length >= 3) {
      const compact = kvLines
        .map((l) => l.replace(/^- \*\*([^*]+)\*\*:\s*/, '$1: '))
        .join(' | ');
      out = out.replace(s1Regex, `${s1[1]}${compact}\n`);
    }
  }

  // Compact Section 2: Stack & Architecture
  const s2Regex = /(##\s+2\.\s+Stack & Architecture\s*\n)([\s\S]*?)(?=\n##\s+|$)/;
  const s2 = out.match(s2Regex);
  if (s2) {
    const lines = s2[2].split(/\r?\n/);
    const bulletSpecs: string[] = [];
    const extras: string[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('- **')) {
        bulletSpecs.push(trimmed.replace(/^- \*\*([^*]+)\*\*:\s*/, '$1: '));
      } else {
        extras.push(trimmed);
      }
    }
    if (bulletSpecs.length >= 3) {
      const merged = [bulletSpecs.join(' | '), ...extras].join('\n');
      out = out.replace(s2Regex, `${s2[1]}${merged}\n`);
    }
  }

  return out;
}

function deduplicateLines(text: string): string {
  const seen = new Set<string>();
  const output: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    const norm = line.trim().toLowerCase().replace(/^[-*]\s+/, '').replace(/^\d+\.\s+(\[[ x]\]\s+)?/, '');
    if (norm.length >= 16) {
      if (seen.has(norm)) continue;
      seen.add(norm);
    }
    output.push(line);
  }
  return output.join('\n');
}

function compactVerificationSection(text: string): string {
  const verRegex = /(##\s+Verification Requirements\s*\n)([\s\S]*?)(?=\n##\s+|$)/;
  const match = text.match(verRegex);
  if (!match) return text;
  if (match[2].trim().length < 110) return text;

  return text.replace(
    verRegex,
    `$1Verify all acceptance criteria: run typecheck, build, and tests; list modified files and test results.\n`,
  );
}

function trimGitSection(text: string): string {
  const gitRegex = /\n*##\s+5\.\s+Git & Branching Conventions\s*\n[\s\S]*?(?=\n##\s+|$)/;
  if (!gitRegex.test(text)) return text;
  return text.replace(gitRegex, '\n').replace(/\n{3,}/g, '\n\n');
}

const OPTIMIZATION_RULES: readonly OptimizationRule[] = [
  {
    id: 'compact_folder_tree',
    category: 'folder_tree',
    title: 'Compact folder structure into grouped inline tree',
    reason: 'Keeps every folder and file path while removing repetitive per-line markdown bullets and prose descriptions.',
    risk: 'safe',
    recommended: true,
    transform: compactFolderStructureSection,
  },
  {
    id: 'terse_context_bullets',
    category: 'structure',
    title: 'Condense Project Context & Stack metadata lines',
    reason: 'Merges multi-line bold markdown bullets into dense pipe-separated specs that LLMs parse just as accurately in fewer tokens.',
    risk: 'safe',
    recommended: true,
    transform: compactContextAndStackSections,
  },
  {
    id: 'remove_filler_phrases',
    category: 'filler',
    title: 'Strip conversational filler & verbose transitions',
    reason: 'Removes redundant phrasing ("Please make sure to", "In order to", "Due to the fact that") without changing requirements.',
    risk: 'safe',
    recommended: true,
    transform: removeFillerPhrases,
  },
  {
    id: 'compact_verification',
    category: 'verification',
    title: 'Tighten verification boilerplate directive',
    reason: 'Replaces multi-sentence verification prose with a crisp single-line check directive.',
    risk: 'safe',
    recommended: true,
    transform: compactVerificationSection,
  },
  {
    id: 'deduplicate_lines',
    category: 'redundancy',
    title: 'Remove duplicate instructions or repeated lines',
    reason: 'Eliminates repeated bullet lines and duplicate criteria that inflate token usage.',
    risk: 'safe',
    recommended: true,
    transform: deduplicateLines,
  },
  {
    id: 'compact_whitespace',
    category: 'whitespace',
    title: 'Normalize excessive blank lines & spacing',
    reason: 'Removes trailing spaces, extra blank lines, and decorative horizontal dividers.',
    risk: 'safe',
    recommended: true,
    transform: compactWhitespace,
  },
  {
    id: 'trim_git_section',
    category: 'git_section',
    title: 'Remove Git & branching section from coding prompt',
    reason: 'Useful when you already ran Git setup from Step 3 and want the coding assistant focused purely on code changes.',
    risk: 'review',
    recommended: false,
    transform: trimGitSection,
  },
];

function classifyImpact(savings: number, originalTokens: number): 'high' | 'medium' | 'low' {
  const ratio = originalTokens > 0 ? savings / originalTokens : 0;
  if (savings >= 35 || ratio >= 0.09) return 'high';
  if (savings >= 12 || ratio >= 0.03) return 'medium';
  return 'low';
}

export function applyTokenOptimizations(
  promptText: string,
  selectedIds: string[],
  workflow?: WorkflowState,
): {
  optimizedPrompt: string;
  beforeTokens: number;
  afterTokens: number;
  savedTokens: number;
  savedPct: number;
  appliedIds: string[];
} {
  const beforeTokens = estimateTokens(promptText).tokens;
  if (!promptText.trim() || selectedIds.length === 0) {
    return {
      optimizedPrompt: promptText,
      beforeTokens,
      afterTokens: beforeTokens,
      savedTokens: 0,
      savedPct: 0,
      appliedIds: [],
    };
  }

  const selected = new Set(selectedIds);
  let working = promptText;
  const appliedIds: string[] = [];

  for (const rule of OPTIMIZATION_RULES) {
    if (!selected.has(rule.id)) continue;
    const next = rule.transform(working, workflow);
    if (next !== working) {
      working = next;
      appliedIds.push(rule.id);
    }
  }

  // Final gentle newline trim so result looks clean
  working = working.replace(/\n{3,}/g, '\n\n').trim() + '\n';

  const afterTokens = estimateTokens(working).tokens;
  const savedTokens = Math.max(0, beforeTokens - afterTokens);
  const savedPct = beforeTokens > 0 ? Number(((savedTokens / beforeTokens) * 100).toFixed(1)) : 0;

  return {
    optimizedPrompt: working,
    beforeTokens,
    afterTokens,
    savedTokens,
    savedPct,
    appliedIds,
  };
}

export function analyzePromptForOptimization(
  promptText: string,
  workflow?: WorkflowState,
): TokenOptimizationReport {
  const originalTokens = estimateTokens(promptText).tokens;
  if (!promptText.trim() || originalTokens === 0) {
    return {
      originalTokens: 0,
      optimizedTokens: 0,
      potentialSavings: 0,
      potentialSavingsPct: 0,
      efficiencyGrade: 'A',
      suggestions: [],
    };
  }

  const suggestions: TokenOptimizationSuggestion[] = [];

  for (const rule of OPTIMIZATION_RULES) {
    const transformed = rule.transform(promptText, workflow);
    if (transformed === promptText) continue;
    const afterTokens = estimateTokens(transformed).tokens;
    const savings = originalTokens - afterTokens;
    if (savings >= 2) {
      suggestions.push({
        id: rule.id,
        category: rule.category,
        title: rule.title,
        reason: rule.reason,
        impact: classifyImpact(savings, originalTokens),
        risk: rule.risk,
        estimatedSavings: savings,
        recommended: rule.recommended,
      });
    }
  }

  // Sort by highest token savings first
  suggestions.sort((a, b) => b.estimatedSavings - a.estimatedSavings);

  const allIds = suggestions.map((s) => s.id);
  const combined = applyTokenOptimizations(promptText, allIds, workflow);

  const wastePct = combined.savedPct;
  let efficiencyGrade: TokenOptimizationReport['efficiencyGrade'] = 'A';
  if (wastePct >= 28) efficiencyGrade = 'D';
  else if (wastePct >= 18) efficiencyGrade = 'C';
  else if (wastePct >= 8) efficiencyGrade = 'B';

  return {
    originalTokens,
    optimizedTokens: combined.afterTokens,
    potentialSavings: combined.savedTokens,
    potentialSavingsPct: combined.savedPct,
    efficiencyGrade,
    suggestions,
  };
}
