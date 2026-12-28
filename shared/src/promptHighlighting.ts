/**
 * GPS-UI-001: Deterministic Local Semantic Prompt Parser, Code Tokenizer,
 * Occurrence Indexer, Incremental Line Cache, and Prompt Insights Engine.
 * Zero external AI calls, zero HTML injection, preserves original prompt text byte-for-byte.
 */

import { estimateTokens } from './generators.js';
import {
  SEMANTIC_CATEGORIES,
  SEMANTIC_CATEGORY_MAP,
  type SemanticCategory,
} from './promptThemeConfig.js';
import { analyzePromptForOptimization } from './tokenOptimizer.js';

export interface HighlightRange {
  start: number;
  end: number;
  text: string;
  categoryId: string;
  lineNumber: number;
  tokenKind: 'heading' | 'keyword' | 'identifier' | 'code_token' | 'placeholder' | 'path' | 'comment';
}

export interface CodeBlockToken {
  text: string;
  role: 'keyword' | 'string' | 'number' | 'comment' | 'type' | 'plain';
}

export interface ParsedPromptLine {
  lineNumber: number;
  raw: string;
  sectionId: string | null;
  sectionCategoryId: string | null;
  lineCategoryId: string | null;
  isHeading: boolean;
  headingLevel: 0 | 1 | 2 | 3;
  isCodeFence: boolean;
  isInsideCodeBlock: boolean;
  codeLanguage: string | null;
  codeTokens?: CodeBlockToken[];
  highlights: HighlightRange[];
}

export interface PromptSection {
  id: string;
  title: string;
  categoryId: string;
  level: 1 | 2 | 3;
  startLine: number;
  endLine: number;
  estimatedTokens: number;
  wordCount: number;
  isIncomplete: boolean;
}

export interface LegendOccurrence {
  categoryId: string;
  lineNumber: number;
  start: number;
  end: number;
  snippet: string;
}

export interface LegendEntry {
  category: SemanticCategory;
  count: number;
  occurrences: LegendOccurrence[];
  isMissingRequired: boolean;
}

export interface PromptInsightsReport {
  totalEstimatedTokens: number;
  totalWords: number;
  totalCharacters: number;
  totalSections: number;
  missingRequiredSections: string[];
  duplicateSections: string[];
  unresolvedPlaceholders: string[];
  repeatedInstructions: string[];
  optimizationOpportunities: { id: string; title: string; estimatedSavings: number }[];
  completenessPct: number;
  isEstimated: true;
}

export interface ParsedPromptDocument {
  lines: ParsedPromptLine[];
  sections: PromptSection[];
  occurrencesByCategory: Record<string, LegendOccurrence[]>;
  legendEntries: LegendEntry[];
}

// --- Section Alias Index ---

interface AliasEntry {
  normalized: string;
  categoryId: string;
}

const SECTION_ALIAS_INDEX: readonly AliasEntry[] = (() => {
  const list: AliasEntry[] = [];
  for (const cat of SEMANTIC_CATEGORIES) {
    const allTerms = [cat.label, ...cat.aliases];
    for (const term of allTerms) {
      const norm = term.trim().toLowerCase();
      if (norm) list.push({ normalized: norm, categoryId: cat.id });
    }
  }
  // Longer aliases take precedence so "Database Schema" beats "Database"
  list.sort((a, b) => b.normalized.length - a.normalized.length);
  return list;
})();

export function resolveSectionCategory(rawHeadingText: string): string {
  const cleaned = rawHeadingText
    .replace(/^#+\s*/, '')
    .replace(/^\d+(?:\.\d+)*[.):-]?\s*/, '')
    .replace(/[:\-–—]+$/, '')
    .trim()
    .toLowerCase();

  if (!cleaned) return 'prompt_title';

  for (const entry of SECTION_ALIAS_INDEX) {
    if (cleaned === entry.normalized) return entry.categoryId;
  }
  for (const entry of SECTION_ALIAS_INDEX) {
    if (cleaned.includes(entry.normalized)) return entry.categoryId;
  }
  return 'prompt_title';
}

// --- Language-Specific Code Block Highlighting (14 languages) ---

const LANG_KEYWORDS: Record<string, Set<string>> = {
  typescript: new Set(['import', 'export', 'from', 'const', 'let', 'var', 'function', 'return', 'async', 'await', 'interface', 'type', 'class', 'extends', 'implements', 'if', 'else', 'for', 'while', 'switch', 'case', 'try', 'catch', 'finally', 'throw', 'new', 'readonly', 'public', 'private', 'protected', 'true', 'false', 'null', 'undefined']),
  javascript: new Set(['import', 'export', 'from', 'const', 'let', 'var', 'function', 'return', 'async', 'await', 'class', 'extends', 'if', 'else', 'for', 'while', 'switch', 'case', 'try', 'catch', 'finally', 'throw', 'new', 'true', 'false', 'null', 'undefined']),
  csharp: new Set(['using', 'namespace', 'public', 'private', 'protected', 'internal', 'class', 'interface', 'record', 'struct', 'async', 'await', 'Task', 'var', 'return', 'if', 'else', 'foreach', 'for', 'while', 'try', 'catch', 'throw', 'new', 'readonly', 'static', 'void', 'true', 'false', 'null']),
  python: new Set(['import', 'from', 'def', 'async', 'await', 'class', 'return', 'if', 'elif', 'else', 'for', 'in', 'while', 'try', 'except', 'finally', 'raise', 'with', 'as', 'pass', 'True', 'False', 'None', 'lambda']),
  sql: new Set(['SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'NOT', 'NULL', 'UNIQUE', 'AND', 'OR']),
  json: new Set(['true', 'false', 'null']),
  yaml: new Set(['true', 'false', 'null', 'yes', 'no']),
  html: new Set(['div', 'span', 'section', 'header', 'footer', 'main', 'nav', 'button', 'input', 'form', 'label', 'table', 'script', 'style', 'html', 'head', 'body']),
  css: new Set(['display', 'flex', 'grid', 'color', 'background', 'border', 'padding', 'margin', 'font-family', 'font-size', 'position', 'width', 'height', '@media', '@import']),
  xml: new Set(['version', 'encoding', 'xmlns']),
  bash: new Set(['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'export', 'echo', 'cd', 'mkdir', 'rm', 'cp', 'mv', 'curl', 'npm', 'npx', 'git', 'docker', 'set']),
  powershell: new Set(['param', 'function', 'if', 'else', 'foreach', 'return', 'try', 'catch', 'throw', 'Get-ChildItem', 'Set-Location', 'Write-Host', 'Write-Error', 'Select-Object', 'Where-Object']),
  dockerfile: new Set(['FROM', 'AS', 'WORKDIR', 'COPY', 'ADD', 'RUN', 'ENV', 'ARG', 'EXPOSE', 'USER', 'LABEL', 'HEALTHCHECK', 'CMD', 'ENTRYPOINT']),
  markdown: new Set(['TODO', 'NOTE', 'IMPORTANT', 'WARNING']),
};

export function normalizeCodeLanguage(raw?: string | null): string {
  const l = (raw || '').trim().toLowerCase();
  if (l === 'ts' || l === 'tsx' || l === 'typescript') return 'typescript';
  if (l === 'js' || l === 'jsx' || l === 'mjs' || l === 'cjs' || l === 'javascript') return 'javascript';
  if (l === 'cs' || l === 'c#' || l === 'csharp') return 'csharp';
  if (l === 'py' || l === 'python') return 'python';
  if (l === 'sql' || l === 'psql' || l === 'postgres') return 'sql';
  if (l === 'json' || l === 'jsonc') return 'json';
  if (l === 'yml' || l === 'yaml') return 'yaml';
  if (l === 'html' || l === 'htm') return 'html';
  if (l === 'css' || l === 'scss') return 'css';
  if (l === 'xml' || l === 'svg') return 'xml';
  if (l === 'sh' || l === 'bash' || l === 'zsh' || l === 'shell') return 'bash';
  if (l === 'ps1' || l === 'pwsh' || l === 'powershell') return 'powershell';
  if (l === 'docker' || l === 'dockerfile') return 'dockerfile';
  if (l === 'md' || l === 'markdown') return 'markdown';
  return 'typescript';
}

export function tokenizeCodeLine(line: string, rawLang?: string | null): CodeBlockToken[] {
  const lang = normalizeCodeLanguage(rawLang);
  const kwSet = LANG_KEYWORDS[lang] || LANG_KEYWORDS.typescript;
  const trimmed = line.trim();

  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('--') ||
    (trimmed.startsWith('#') && (lang === 'python' || lang === 'bash' || lang === 'yaml' || lang === 'powershell' || lang === 'dockerfile'))
  ) {
    return [{ text: line, role: 'comment' }];
  }

  const tokens: CodeBlockToken[] = [];
  const regex = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_@][A-Za-z0-9_-]*\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(line)) !== null) {
    if (m.index > last) {
      tokens.push({ text: line.slice(last, m.index), role: 'plain' });
    }
    const word = m[0];
    if (word.startsWith('"') || word.startsWith("'") || word.startsWith('`')) {
      tokens.push({ text: word, role: 'string' });
    } else if (/^\d/.test(word)) {
      tokens.push({ text: word, role: 'number' });
    } else if (kwSet.has(word) || (lang === 'sql' && kwSet.has(word.toUpperCase()))) {
      tokens.push({ text: word, role: 'keyword' });
    } else if (/^[A-Z][A-Za-z0-9_]{2,}$/.test(word)) {
      tokens.push({ text: word, role: 'type' });
    } else {
      tokens.push({ text: word, role: 'plain' });
    }
    last = m.index + word.length;
  }

  if (last < line.length) {
    tokens.push({ text: line.slice(last), role: 'plain' });
  }
  return tokens;
}

// --- Inline Semantic Rule Engine ---

interface InlinePatternRule {
  categoryId: string;
  tokenKind: HighlightRange['tokenKind'];
  regex: RegExp;
}

const INLINE_RULES: readonly InlinePatternRule[] = [
  // Priority & Status (highest specificity first)
  {
    categoryId: 'restricted_never',
    tokenKind: 'keyword',
    regex: /\[REDACTED(?:_[A-Z0-9_]+)?\]|\b(?:MUST NOT|DO NOT|NEVER|FORBIDDEN|PROHIBITED|AVOID)\b/g,
  },
  {
    categoryId: 'required_must',
    tokenKind: 'keyword',
    regex: /\b(?:MUST|REQUIRED|MANDATORY|SHALL|STRICTLY)\b/g,
  },
  {
    categoryId: 'recommended_should',
    tokenKind: 'keyword',
    regex: /\b(?:SHOULD|RECOMMENDED|PREFER)\b/g,
  },
  {
    categoryId: 'optional_may',
    tokenKind: 'keyword',
    regex: /\b(?:OPTIONAL|MAY)\b/g,
  },
  {
    categoryId: 'important',
    tokenKind: 'keyword',
    regex: /\b(?:IMPORTANT|CRITICAL)\b/g,
  },
  {
    categoryId: 'warning',
    tokenKind: 'keyword',
    regex: /\b(?:WARNING|CAUTION)\b/g,
  },
  {
    categoryId: 'error',
    tokenKind: 'keyword',
    regex: /\b(?:ERROR|FAILED|BLOCKED|EXCEPTION)\b/g,
  },
  {
    categoryId: 'completed_verified',
    tokenKind: 'keyword',
    regex: /\b(?:COMPLETED|VERIFIED|PASSED|DONE)\b|\[x\]/gi,
  },
  {
    categoryId: 'pending_todo',
    tokenKind: 'keyword',
    regex: /\b(?:TODO|FIXME|PENDING|WIP)\b|\[\s\]/g,
  },
  {
    categoryId: 'deprecated',
    tokenKind: 'keyword',
    regex: /\b(?:DEPRECATED|OBSOLETE|LEGACY)\b/g,
  },

  // Placeholders & Template variables
  {
    categoryId: 'placeholders',
    tokenKind: 'placeholder',
    regex: /\{\{[A-Za-z0-9_.-]+\}\}|<[A-Z][A-Z0-9_-]{2,}>/g,
  },

  // Git commands
  {
    categoryId: 'git_commands',
    tokenKind: 'code_token',
    regex: /\bgit\s+(?:init|clone|checkout|switch|branch|commit|push|pull|merge|rebase|status|add|tag)(?:\s+[^\n`]+)?/g,
  },

  // API endpoints & HTTP methods
  {
    categoryId: 'api_specifications',
    tokenKind: 'identifier',
    regex: /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\/[A-Za-z0-9_/:.-]+|\/api\/[A-Za-z0-9_/:.-]+/g,
  },

  // Connection strings & URLs
  {
    categoryId: 'connection_settings',
    tokenKind: 'identifier',
    regex: /\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqp|https?):\/\/[^\s'"`)]+/gi,
  },

  // Environment variables (UPPER_SNAKE_CASE with at least one underscore)
  {
    categoryId: 'environment_variables',
    tokenKind: 'identifier',
    regex: /\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g,
  },

  // Directory paths (Windows & Unix)
  {
    categoryId: 'directory_paths',
    tokenKind: 'path',
    regex: /(?:[A-Za-z]:\\(?:[\w.-]+\\)+[\w.-]*|(?:\.{0,2}\/)?(?:src|client|server|shared|docs|app|packages|config|components|services|routes|models)\/[A-Za-z0-9_./-]*)/g,
  },

  // File names with common extensions
  {
    categoryId: 'file_names',
    tokenKind: 'path',
    regex: /\b[A-Za-z0-9_.-]+\.(?:tsx?|jsx?|mjs|cjs|json|ya?ml|toml|sql|prisma|py|cs|go|rs|java|md|html|css|scss|xml|sh|ps1|cmd|env)\b|\bDockerfile\b/g,
  },

  // Version numbers
  {
    categoryId: 'version_numbers',
    tokenKind: 'identifier',
    regex: /\bv?\d+\.\d+(?:\.\d+)?(?:-[A-Za-z0-9.]+)?\b/g,
  },

  // Frameworks
  {
    categoryId: 'frameworks',
    tokenKind: 'identifier',
    regex: /\b(?:React(?:\s+\d+)?|Next\.js|Angular|Vue(?:\.js)?|Svelte|Express|NestJS|FastAPI|Django|Flask|Spring Boot|ASP\.NET(?:\s+Core)?|Tailwind CSS|Vite|Mongoose|Prisma)\b/g,
  },

  // Programming languages
  {
    categoryId: 'programming_languages',
    tokenKind: 'identifier',
    regex: /\b(?:TypeScript|JavaScript|Python|C#|Golang|Rust|Java|Kotlin|SQL|HTML5?|CSS3?|PowerShell|Bash|YAML|JSON|XML|Markdown)\b/g,
  },

  // Design patterns & principles
  {
    categoryId: 'design_patterns',
    tokenKind: 'identifier',
    regex: /\b(?:SOLID|DRY|KISS|CQRS|Event Sourcing|Clean Architecture|Hexagonal|Modular Monolith|Microservices|Repository Pattern|Factory Pattern|Singleton|Dependency Injection)\b/g,
  },

  // Naming conventions
  {
    categoryId: 'naming_conventions',
    tokenKind: 'identifier',
    regex: /\b(?:camelCase|PascalCase|snake_case|kebab-case|UPPER_SNAKE_CASE)\b/g,
  },

  // Database engines & SQL table/column cues
  {
    categoryId: 'database',
    tokenKind: 'identifier',
    regex: /\b(?:MongoDB|PostgreSQL|MySQL|SQLite|Redis|DynamoDB|Cassandra|Supabase|Firestore)\b/g,
  },
  {
    categoryId: 'database_tables',
    tokenKind: 'identifier',
    regex: /\b(?:TABLE|COLLECTION)\s+[A-Za-z_][A-Za-z0-9_]*/gi,
  },
  {
    categoryId: 'database_columns',
    tokenKind: 'identifier',
    regex: /\b(?:PRIMARY KEY|FOREIGN KEY|REFERENCES|UNIQUE INDEX)\b/gi,
  },

  // Interfaces (I-prefixed PascalCase or explicit interface keyword)
  {
    categoryId: 'interfaces',
    tokenKind: 'identifier',
    regex: /\binterface\s+[A-Z][A-Za-z0-9_]*|\bI[A-Z][a-z][A-Za-z0-9_]+\b/g,
  },

  // Methods / function invocations
  {
    categoryId: 'methods',
    tokenKind: 'identifier',
    regex: /\b[a-z][A-Za-z0-9_]{2,}\(\)/g,
  },

  // Class / Service / Component PascalCase identifiers
  {
    categoryId: 'class_names',
    tokenKind: 'identifier',
    regex: /\b[A-Z][a-z]+[A-Z][A-Za-z0-9]*(?:Service|Store|Model|Controller|Router|Manager|Provider|Component|Editor|Viewer|Panel|Wizard|Modal)\b/g,
  },
];

function extractInlineHighlights(line: string, lineNumber: number): HighlightRange[] {
  const candidates: HighlightRange[] = [];

  for (const rule of INLINE_RULES) {
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      if (m[0].length === 0) break;
      candidates.push({
        start: m.index,
        end: m.index + m[0].length,
        text: m[0],
        categoryId: rule.categoryId,
        lineNumber,
        tokenKind: rule.tokenKind,
      });
    }
  }

  // Sort by start index, then longer match first, and eliminate overlaps
  candidates.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlapping: HighlightRange[] = [];
  let cursor = 0;
  for (const c of candidates) {
    if (c.start >= cursor) {
      nonOverlapping.push(c);
      cursor = c.end;
    }
  }
  return nonOverlapping;
}

function detectPlainHeading(trimmed: string): { isHeading: boolean; level: 0 | 1 | 2 | 3 } {
  if (/^#\s+\S/.test(trimmed)) return { isHeading: true, level: 1 };
  if (/^##\s+\S/.test(trimmed)) return { isHeading: true, level: 2 };
  if (/^#{3,6}\s+\S/.test(trimmed)) return { isHeading: true, level: 3 };

  // Numbered section title like "1. OBJECTIVE" or "2. Architecture"
  if (/^\d+\.\s+[A-Z][A-Za-z0-9 /&()-]{2,64}$/.test(trimmed) && !trimmed.endsWith('.')) {
    return { isHeading: true, level: 2 };
  }

  // Plain-text section title ending in ":" matching a known alias
  if (/^[A-Z][A-Za-z0-9 /&()-]{2,45}:$/.test(trimmed)) {
    const resolved = resolveSectionCategory(trimmed);
    if (resolved !== 'prompt_title') return { isHeading: true, level: 2 };
  }

  return { isHeading: false, level: 0 };
}

export interface ParsePromptOptions {
  expectedRequiredSections?: string[];
  isSynthesizedFromMetadata?: boolean;
}

/**
 * Incremental line-level cache so single-line edits avoid reparsing unchanged lines.
 */
export class IncrementalPromptParser {
  private inlineCache = new Map<string, HighlightRange[]>();
  private codeCache = new Map<string, CodeBlockToken[]>();

  private getInlineCached(rawLine: string, lineNumber: number): HighlightRange[] {
    const cached = this.inlineCache.get(rawLine);
    if (cached) {
      return cached.map((r) => ({ ...r, lineNumber }));
    }
    const computed = extractInlineHighlights(rawLine, lineNumber);
    if (this.inlineCache.size > 2000) this.inlineCache.clear();
    this.inlineCache.set(rawLine, computed);
    return computed;
  }

  private getCodeCached(rawLine: string, lang: string): CodeBlockToken[] {
    const key = `${lang}\u0000${rawLine}`;
    const cached = this.codeCache.get(key);
    if (cached) return cached;
    const computed = tokenizeCodeLine(rawLine, lang);
    if (this.codeCache.size > 2000) this.codeCache.clear();
    this.codeCache.set(key, computed);
    return computed;
  }

  parse(text: string, options: ParsePromptOptions = {}): ParsedPromptDocument {
    const rawLines = text.split(/\r?\n/);
    const lines: ParsedPromptLine[] = [];
    const sections: PromptSection[] = [];
    const occurrencesByCategory: Record<string, LegendOccurrence[]> = {};

    const recordOccurrence = (
      categoryId: string,
      lineNumber: number,
      start: number,
      end: number,
      snippet: string,
    ) => {
      if (!SEMANTIC_CATEGORY_MAP.has(categoryId)) return;
      const list = occurrencesByCategory[categoryId] || [];
      list.push({ categoryId, lineNumber, start, end, snippet: snippet.slice(0, 90) });
      occurrencesByCategory[categoryId] = list;
    };

    let inCodeBlock = false;
    let currentCodeLang: string | null = null;
    let activeSection: {
      id: string;
      title: string;
      categoryId: string;
      level: 1 | 2 | 3;
      startLine: number;
      bodyLines: string[];
    } | null = null;

    const finalizeSection = (endLine: number) => {
      if (!activeSection) return;
      const bodyText = activeSection.bodyLines.join('\n').trim();
      const stats = estimateTokens(bodyText || activeSection.title);
      sections.push({
        id: activeSection.id,
        title: activeSection.title,
        categoryId: activeSection.categoryId,
        level: activeSection.level,
        startLine: activeSection.startLine,
        endLine,
        estimatedTokens: stats.tokens,
        wordCount: stats.words,
        isIncomplete: bodyText.length < 8,
      });
      activeSection = null;
    };

    for (let i = 0; i < rawLines.length; i += 1) {
      const raw = rawLines[i];
      const trimmed = raw.trim();
      const lineNumber = i + 1;

      // Fenced code blocks take strict precedence over section detection
      if (trimmed.startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true;
          currentCodeLang = normalizeCodeLanguage(trimmed.slice(3).trim());
        } else {
          inCodeBlock = false;
          currentCodeLang = null;
        }
        if (activeSection) activeSection.bodyLines.push(raw);
        lines.push({
          lineNumber,
          raw,
          sectionId: activeSection?.id || null,
          sectionCategoryId: activeSection?.categoryId || null,
          lineCategoryId: null,
          isHeading: false,
          headingLevel: 0,
          isCodeFence: true,
          isInsideCodeBlock: inCodeBlock,
          codeLanguage: currentCodeLang,
          highlights: [],
        });
        continue;
      }

      if (inCodeBlock) {
        if (activeSection) activeSection.bodyLines.push(raw);
        const codeTokens = this.getCodeCached(raw, currentCodeLang || 'typescript');
        lines.push({
          lineNumber,
          raw,
          sectionId: activeSection?.id || null,
          sectionCategoryId: activeSection?.categoryId || null,
          lineCategoryId: null,
          isHeading: false,
          headingLevel: 0,
          isCodeFence: false,
          isInsideCodeBlock: true,
          codeLanguage: currentCodeLang,
          codeTokens,
          highlights: [],
        });
        continue;
      }

      const heading = detectPlainHeading(trimmed);
      if (heading.isHeading && heading.level > 0) {
        finalizeSection(lineNumber - 1);
        const catId = heading.level === 1 ? 'prompt_title' : resolveSectionCategory(trimmed);
        const title = trimmed.replace(/^#+\s*/, '').replace(/:$/, '').trim();
        const sectionId = `sec-${lineNumber}`;
        activeSection = {
          id: sectionId,
          title,
          categoryId: catId,
          level: heading.level as 1 | 2 | 3,
          startLine: lineNumber,
          bodyLines: [],
        };
        recordOccurrence(catId, lineNumber, 0, raw.length, title);

        lines.push({
          lineNumber,
          raw,
          sectionId,
          sectionCategoryId: catId,
          lineCategoryId: catId,
          isHeading: true,
          headingLevel: heading.level,
          isCodeFence: false,
          isInsideCodeBlock: false,
          codeLanguage: null,
          highlights: [
            {
              start: 0,
              end: raw.length,
              text: raw,
              categoryId: catId,
              lineNumber,
              tokenKind: 'heading',
            },
          ],
        });
        continue;
      }

      if (activeSection) {
        activeSection.bodyLines.push(raw);
      }

      // Comment / blockquote line
      if (/^>\s*/.test(trimmed) || /^\/\//.test(trimmed)) {
        recordOccurrence('comments', lineNumber, 0, raw.length, trimmed);
        lines.push({
          lineNumber,
          raw,
          sectionId: activeSection?.id || null,
          sectionCategoryId: activeSection?.categoryId || null,
          lineCategoryId: 'comments',
          isHeading: false,
          headingLevel: 0,
          isCodeFence: false,
          isInsideCodeBlock: false,
          codeLanguage: null,
          highlights: [
            {
              start: 0,
              end: raw.length,
              text: raw,
              categoryId: 'comments',
              lineNumber,
              tokenKind: 'comment',
            },
          ],
        });
        continue;
      }

      // Inline semantic token extraction (paragraphs stay #E2E8F0; only targeted tokens colored)
      const highlights = this.getInlineCached(raw, lineNumber);
      for (const h of highlights) {
        recordOccurrence(h.categoryId, lineNumber, h.start, h.end, h.text);
      }

      // Checklist items under Acceptance Criteria or instructions
      let lineCategoryId: string | null = null;
      if (/^[-*]\s+\[[xX]\]\s+/.test(trimmed)) {
        lineCategoryId = 'completed_verified';
      } else if (/^[-*]\s+\[\s\]\s+/.test(trimmed)) {
        lineCategoryId = activeSection?.categoryId === 'acceptance_criteria' ? 'acceptance_criteria' : 'pending_todo';
        if (activeSection?.categoryId === 'acceptance_criteria') {
          recordOccurrence('acceptance_criteria', lineNumber, 0, raw.length, trimmed);
        }
      } else if (/^\d+\.\s+/.test(trimmed) && activeSection?.categoryId === 'instructions') {
        lineCategoryId = 'instructions';
      }

      lines.push({
        lineNumber,
        raw,
        sectionId: activeSection?.id || null,
        sectionCategoryId: activeSection?.categoryId || null,
        lineCategoryId,
        isHeading: false,
        headingLevel: 0,
        isCodeFence: false,
        isInsideCodeBlock: false,
        codeLanguage: null,
        highlights,
      });
    }

    finalizeSection(rawLines.length);

    // Only classify as generated_content when explicitly known from application metadata
    if (options.isSynthesizedFromMetadata && text.trim().length > 0) {
      recordOccurrence('generated_content', 1, 0, Math.min(rawLines[0]?.length || 0, 40), 'Synthesized prompt metadata');
    }

    const expectedSet = new Set(options.expectedRequiredSections || []);
    const legendEntries: LegendEntry[] = SEMANTIC_CATEGORIES.map((category) => {
      const occs = occurrencesByCategory[category.id] || [];
      return {
        category,
        count: occs.length,
        occurrences: occs,
        isMissingRequired: expectedSet.has(category.id) && occs.length === 0,
      };
    });

    return {
      lines,
      sections,
      occurrencesByCategory,
      legendEntries,
    };
  }
}

const sharedParser = new IncrementalPromptParser();

export function parsePromptDocument(
  text: string,
  options: ParsePromptOptions = {},
): ParsedPromptDocument {
  return sharedParser.parse(text, options);
}

/**
 * Resolve the active semantic category at a given 1-based line and 0-based column cursor offset.
 */
export function getSemanticCategoryAtCursor(
  doc: ParsedPromptDocument,
  lineNumber: number,
  column: number,
): string | null {
  const line = doc.lines[lineNumber - 1];
  if (!line) return null;

  for (const h of line.highlights) {
    if (column >= h.start && column <= h.end) {
      return h.categoryId;
    }
  }
  return line.lineCategoryId || line.sectionCategoryId || null;
}

/**
 * Compute deterministic, non-fabricated Prompt Insights reusing existing token/optimizer services.
 */
export function computePromptInsights(
  text: string,
  doc: ParsedPromptDocument,
  expectedRequiredSections: string[] = [],
): PromptInsightsReport {
  const stats = estimateTokens(text);
  const optReport = analyzePromptForOptimization(text);

  // Missing required sections (only when template specifies expected sections)
  const presentCategories = new Set(doc.sections.map((s) => s.categoryId));
  const missingRequiredSections = expectedRequiredSections
    .filter((catId) => !presentCategories.has(catId))
    .map((catId) => SEMANTIC_CATEGORY_MAP.get(catId)?.label || catId);

  // Duplicate section titles
  const seenTitles = new Map<string, number>();
  const duplicateSections: string[] = [];
  for (const sec of doc.sections) {
    const key = sec.title.trim().toLowerCase();
    const count = (seenTitles.get(key) || 0) + 1;
    seenTitles.set(key, count);
    if (count === 2) duplicateSections.push(sec.title);
  }

  // Unresolved placeholders
  const placeholderMatches = text.match(/\{\{[A-Za-z0-9_.-]+\}\}|<[A-Z][A-Z0-9_-]{2,}>|\bTBD\b/g) || [];
  const unresolvedPlaceholders = Array.from(new Set(placeholderMatches));

  // Repeated non-empty instruction/bullet lines
  const seenLines = new Map<string, number>();
  const repeatedInstructions: string[] = [];
  for (const line of doc.lines) {
    if (line.isInsideCodeBlock || line.isHeading) continue;
    const norm = line.raw.trim().replace(/^[-*\d.)]+\s*/, '').toLowerCase();
    if (norm.length < 20) continue;
    const cnt = (seenLines.get(norm) || 0) + 1;
    seenLines.set(norm, cnt);
    if (cnt === 2) repeatedInstructions.push(line.raw.trim().slice(0, 80));
  }

  // Completeness percentage
  let completenessPct = 0;
  if (text.trim().length === 0) {
    completenessPct = 0;
  } else if (expectedRequiredSections.length > 0) {
    const satisfied = expectedRequiredSections.length - missingRequiredSections.length;
    completenessPct = Math.round((satisfied / expectedRequiredSections.length) * 100);
  } else {
    const nonEmptySections = doc.sections.filter((s) => !s.isIncomplete).length;
    const sectionScore = doc.sections.length > 0 ? Math.round((nonEmptySections / doc.sections.length) * 100) : 50;
    const placeholderPenalty = Math.min(30, unresolvedPlaceholders.length * 10);
    completenessPct = Math.max(0, sectionScore - placeholderPenalty);
  }

  return {
    totalEstimatedTokens: stats.tokens,
    totalWords: stats.words,
    totalCharacters: stats.characters,
    totalSections: doc.sections.length,
    missingRequiredSections,
    duplicateSections,
    unresolvedPlaceholders,
    repeatedInstructions,
    optimizationOpportunities: optReport.suggestions.map((s) => ({
      id: s.id,
      title: s.title,
      estimatedSavings: s.estimatedSavings,
    })),
    completenessPct,
    isEstimated: true,
  };
}
