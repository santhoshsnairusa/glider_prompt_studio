import type { DataSafetyFinding, DataSafetyReport, WorkflowState } from './types.js';

interface SafetyPattern {
  kind: DataSafetyFinding['kind'];
  severity: DataSafetyFinding['severity'];
  label: string;
  regex: RegExp;
  replacement: string;
  isPlaceholder?: (match: string) => boolean;
}

const PLACEHOLDER_WORDS =
  /(example|sample|placeholder|changeme|change-me|your[_-]?|dummy|test[_-]?key|xxxx|<[^>]+>|\[REDACTED)/i;

const SAFETY_PATTERNS: readonly SafetyPattern[] = [
  {
    kind: 'private_key',
    severity: 'high',
    label: 'Private Cryptographic Key',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    kind: 'db_credentials',
    severity: 'high',
    label: 'Database URI with Embedded Credentials',
    regex: /\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqp):\/\/[^:\s'"`]+:[^@\s'"`]+@[^\s'"`]+/gi,
    replacement: '[REDACTED_DATABASE_URI]',
    isPlaceholder: (m) =>
      /postgres:postgres@localhost|root:root@localhost|:pass(?:word)?@|:<[^>]+>@|\[REDACTED/i.test(m),
  },
  {
    kind: 'api_key',
    severity: 'high',
    label: 'Cloud / AI / Git API Key',
    regex:
      /\b(?:sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{15,}|sq0[a-z]{3}-[A-Za-z0-9_-]{20,})\b/g,
    replacement: '[REDACTED_API_KEY]',
    isPlaceholder: (m) => PLACEHOLDER_WORDS.test(m),
  },
  {
    kind: 'jwt_token',
    severity: 'high',
    label: 'JSON Web Token (JWT)',
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  {
    kind: 'bearer_token',
    severity: 'high',
    label: 'Authorization Bearer Token',
    regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/g,
    replacement: 'Bearer [REDACTED_TOKEN]',
    isPlaceholder: (m) => PLACEHOLDER_WORDS.test(m),
  },
  {
    kind: 'env_secret',
    severity: 'medium',
    label: 'Hardcoded Secret / Password Assignment',
    regex:
      /\b((?:API_KEY|SECRET_KEY|CLIENT_SECRET|AUTH_SECRET|JWT_SECRET|ACCESS_TOKEN|PRIVATE_KEY|DB_PASSWORD|PASSWORD)\s*[:=]\s*['"]?)([^\s'"`\r\n]{8,})(['"]?)/gi,
    replacement: '$1[REDACTED_SECRET]$3',
    isPlaceholder: (m) => PLACEHOLDER_WORDS.test(m),
  },
  {
    kind: 'local_path',
    severity: 'low',
    label: 'Local User Home Directory Path',
    regex: /(?:[A-Za-z]:\\Users\\[^\\\s'"`]+(?:\\[^\s'"`]*)?|\/(?:Users|home)\/[^/\s'"`]+(?:\/[^\s'"`]*)?)/g,
    replacement: '[LOCAL_USER_PATH]',
  },
  {
    kind: 'email',
    severity: 'low',
    label: 'Email Address (PII)',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
    isPlaceholder: (m) => /example\.(com|org|net)$/i.test(m),
  },
];

function maskSnippet(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= 14) return `${clean.slice(0, 3)}••••`;
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

export function scanTextForSensitiveData(text: string): DataSafetyReport {
  if (!text || !text.trim()) {
    return { status: 'safe', highCount: 0, mediumCount: 0, lowCount: 0, findings: [] };
  }

  const findings: DataSafetyFinding[] = [];
  let idxCounter = 0;

  for (const pattern of SAFETY_PATTERNS) {
    const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const matched = match[0];
      if (pattern.isPlaceholder && pattern.isPlaceholder(matched)) continue;
      idxCounter += 1;
      findings.push({
        id: `ds-${pattern.kind}-${idxCounter}`,
        kind: pattern.kind,
        severity: pattern.severity,
        label: pattern.label,
        maskedSnippet: maskSnippet(matched),
        line: lineNumberAt(text, match.index),
        replacement: pattern.replacement,
      });
    }
  }

  const highCount = findings.filter((f) => f.severity === 'high').length;
  const mediumCount = findings.filter((f) => f.severity === 'medium').length;
  const lowCount = findings.filter((f) => f.severity === 'low').length;

  const status: DataSafetyReport['status'] =
    highCount > 0 ? 'critical' : mediumCount > 0 || lowCount > 0 ? 'warning' : 'safe';

  return {
    status,
    highCount,
    mediumCount,
    lowCount,
    findings,
  };
}

export function redactSensitiveData(
  text: string,
  options: { includeLocalPaths?: boolean; includeEmails?: boolean } = {},
): {
  redactedText: string;
  redactionCount: number;
  appliedLabels: string[];
} {
  const { includeLocalPaths = false, includeEmails = false } = options;
  let working = text;
  let redactionCount = 0;
  const labels = new Set<string>();

  for (const pattern of SAFETY_PATTERNS) {
    if (pattern.kind === 'local_path' && !includeLocalPaths) continue;
    if (pattern.kind === 'email' && !includeEmails) continue;

    const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
    working = working.replace(regex, (...args) => {
      const fullMatch = String(args[0]);
      if (pattern.isPlaceholder && pattern.isPlaceholder(fullMatch)) {
        return fullMatch;
      }
      redactionCount += 1;
      labels.add(pattern.label);
      if (pattern.kind === 'env_secret') {
        const prefix = String(args[1] || '');
        const quote = String(args[3] || '');
        return `${prefix}[REDACTED_SECRET]${quote}`;
      }
      return pattern.replacement;
    });
  }

  return {
    redactedText: working,
    redactionCount,
    appliedLabels: Array.from(labels),
  };
}

export function sanitizeWorkflowForExport(
  workflow: WorkflowState,
  options: { stripLocalPaths?: boolean; redactSecrets?: boolean; includeEmails?: boolean } = {},
): WorkflowState {
  const { stripLocalPaths = true, redactSecrets = true, includeEmails = false } = options;
  const clone: WorkflowState = JSON.parse(JSON.stringify(workflow));

  const cleanText = (val: string): string => {
    if (!redactSecrets || !val) return val;
    return redactSensitiveData(val, {
      includeLocalPaths: stripLocalPaths,
      includeEmails,
    }).redactedText;
  };

  if (stripLocalPaths) {
    if (clone.projectSetup.localWorkspacePath) {
      clone.projectSetup.localWorkspacePath = './workspace';
    }
    if (clone.workspaceGit.lastScaffold?.targetPath) {
      clone.workspaceGit.lastScaffold.targetPath = './workspace';
    }
  }

  clone.projectSetup.description = cleanText(clone.projectSetup.description);
  clone.projectSetup.goals = cleanText(clone.projectSetup.goals);
  clone.stackArchitecture.architectureNotes = cleanText(clone.stackArchitecture.architectureNotes);
  clone.workspaceGit.gitRemoteUrl = cleanText(clone.workspaceGit.gitRemoteUrl);

  clone.storyFeature.items = clone.storyFeature.items.map((item) => ({
    ...item,
    summary: cleanText(item.summary),
    technicalConstraints: cleanText(item.technicalConstraints),
  }));

  clone.prompt.customInstructions = cleanText(clone.prompt.customInstructions);
  clone.prompt.generatedPrompt = cleanText(clone.prompt.generatedPrompt);
  clone.prompt.editedPrompt = cleanText(clone.prompt.editedPrompt);
  if (clone.prompt.lastOptimization?.previousPrompt) {
    clone.prompt.lastOptimization.previousPrompt = cleanText(clone.prompt.lastOptimization.previousPrompt);
  }
  clone.prompt.drafts = clone.prompt.drafts.map((d) => ({
    ...d,
    content: cleanText(d.content),
  }));

  clone.verification.draftEvidenceNotes = cleanText(clone.verification.draftEvidenceNotes);
  clone.verification.records = clone.verification.records.map((r) => ({
    ...r,
    evidenceNotes: cleanText(r.evidenceNotes),
  }));
  if (clone.verification.latestRecord) {
    clone.verification.latestRecord.evidenceNotes = cleanText(clone.verification.latestRecord.evidenceNotes);
  }

  return clone;
}
