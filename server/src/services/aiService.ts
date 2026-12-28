import { config } from '../config.js';

export type AiIconStatus = 'green' | 'orange';

export interface AiStatusResult {
  connected: boolean;
  iconStatus: AiIconStatus;
  provider: string;
  model: string;
  endpointUrl: string;
  modelAvailable: boolean;
  availableModels: string[];
  latencyMs: number | null;
  reason: string;
  checkedAt: string;
}

export interface AiOverrideOptions {
  provider?: string;
  endpointUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface AiCompletionResult {
  content: string;
  model: string;
  provider: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  durationMs: number;
}

export interface StorySuggestionResult {
  refinedSummary?: string;
  acceptanceCriteria: string[];
  impactedAreas?: string;
  technicalConstraints?: string;
  nonGoals?: string;
  model: string;
  usage: AiCompletionResult['usage'];
  durationMs: number;
}

export interface BrainstormIdeaResult {
  refinedTitle: string;
  refinedSummary: string;
  stories: {
    title: string;
    summary: string;
    acceptanceCriteria: string[];
  }[];
  tradeoffs: string[];
  model: string;
  usage: AiCompletionResult['usage'];
  durationMs: number;
}

interface CachedStatus {
  result: AiStatusResult;
  expiresAt: number;
}

let cachedDefaultStatus: CachedStatus | null = null;
const STATUS_CACHE_TTL_MS = 30_000;

export function clearAiStatusCache(): void {
  cachedDefaultStatus = null;
}

/**
 * Normalizes any Ollama / OpenAI-compatible base or full URL into a chat completions endpoint
 * plus a models-list probe endpoint.
 */
export function resolveAiEndpoints(rawUrl: string): {
  chatUrl: string;
  modelsUrl: string;
  ollamaTagsUrl: string;
  origin: string;
} {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`Invalid AI endpoint URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('AI endpoint URL must use http:// or https://');
  }

  const origin = parsed.origin;
  const lowerPath = parsed.pathname.toLowerCase();

  let chatUrl = cleaned;
  let modelsUrl = `${origin}/v1/models`;

  if (lowerPath.endsWith('/v1/chat/completions')) {
    chatUrl = cleaned;
    modelsUrl = cleaned.replace(/\/chat\/completions$/i, '/models');
  } else if (lowerPath.endsWith('/v1/completions')) {
    chatUrl = cleaned.replace(/\/completions$/i, '/chat/completions');
    modelsUrl = cleaned.replace(/\/completions$/i, '/models');
  } else if (lowerPath.endsWith('/v1')) {
    chatUrl = `${cleaned}/chat/completions`;
    modelsUrl = `${cleaned}/models`;
  } else if (lowerPath.endsWith('/api/chat') || lowerPath.endsWith('/api/generate')) {
    chatUrl = `${origin}/v1/chat/completions`;
    modelsUrl = `${origin}/v1/models`;
  } else if (lowerPath === '' || lowerPath === '/') {
    chatUrl = `${origin}/v1/chat/completions`;
    modelsUrl = `${origin}/v1/models`;
  } else {
    chatUrl = `${cleaned}/v1/chat/completions`;
    modelsUrl = `${cleaned}/v1/models`;
  }

  return {
    chatUrl,
    modelsUrl,
    ollamaTagsUrl: `${origin}/api/tags`,
    origin,
  };
}

function resolveEffectiveSettings(override?: AiOverrideOptions) {
  const provider = (override?.provider || config.ai.provider || 'ollama').trim().toLowerCase();
  const model = (override?.model || config.ai.model || 'qwen2.5:1.5b').trim();
  const endpointUrl = (override?.endpointUrl || config.ai.endpointUrl || '').trim();
  const apiKey = (override?.apiKey !== undefined ? override.apiKey : config.ai.apiKey).trim();
  return { provider, model, endpointUrl, apiKey };
}

function pickBestInstalledModel(available: string[]): string | null {
  if (available.length === 0) return null;
  const preferred =
    available.find((m) => /^qwen2\.5-coder/i.test(m)) ||
    available.find((m) => /^qwen2\.5/i.test(m)) ||
    available.find((m) => /coder/i.test(m)) ||
    available[0];
  return preferred || null;
}

function modelMatches(configured: string, available: string[]): boolean {
  const target = configured.trim().toLowerCase();
  if (!target || available.length === 0) return false;
  return available.some((m) => {
    const low = m.trim().toLowerCase();
    return low === target || low === `${target}:latest` || low.startsWith(`${target}:`);
  });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAiStatus(
  options?: AiOverrideOptions & { force?: boolean },
): Promise<AiStatusResult> {
  const hasCustomOverride = Boolean(options?.endpointUrl || options?.model || options?.provider || options?.apiKey);

  if (!hasCustomOverride && !options?.force && cachedDefaultStatus && Date.now() < cachedDefaultStatus.expiresAt) {
    return cachedDefaultStatus.result;
  }

  const { provider, model, endpointUrl, apiKey } = resolveEffectiveSettings(options);
  const checkedAt = new Date().toISOString();

  if (!endpointUrl) {
    const res: AiStatusResult = {
      connected: false,
      iconStatus: 'orange',
      provider,
      model,
      endpointUrl: '',
      modelAvailable: false,
      availableModels: [],
      latencyMs: null,
      reason: 'AI endpoint URL is not configured.',
      checkedAt,
    };
    if (!hasCustomOverride) {
      cachedDefaultStatus = { result: res, expiresAt: Date.now() + STATUS_CACHE_TTL_MS };
    }
    return res;
  }

  let endpoints: ReturnType<typeof resolveAiEndpoints>;
  try {
    endpoints = resolveAiEndpoints(endpointUrl);
  } catch (err) {
    const res: AiStatusResult = {
      connected: false,
      iconStatus: 'orange',
      provider,
      model,
      endpointUrl,
      modelAvailable: false,
      availableModels: [],
      latencyMs: null,
      reason: err instanceof Error ? err.message : 'Invalid AI endpoint URL',
      checkedAt,
    };
    if (!hasCustomOverride) {
      cachedDefaultStatus = { result: res, expiresAt: Date.now() + STATUS_CACHE_TTL_MS };
    }
    return res;
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const startedAt = Date.now();
  let availableModels: string[] = [];
  let connected = false;
  let errorDetail = '';

  try {
    const res = await fetchWithTimeout(endpoints.modelsUrl, { method: 'GET', headers }, 6000);
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        data?: { id?: string }[];
        models?: { name?: string; id?: string }[];
      };
      if (Array.isArray(data.data)) {
        availableModels = data.data.map((m) => String(m?.id || '').trim()).filter(Boolean);
      } else if (Array.isArray(data.models)) {
        availableModels = data.models.map((m) => String(m?.name || m?.id || '').trim()).filter(Boolean);
      }
      connected = true;
    } else {
      errorDetail = `HTTP ${res.status} from ${endpoints.modelsUrl}`;
    }
  } catch (err) {
    errorDetail = err instanceof Error ? err.message : String(err);
  }

  // Fallback probe for native Ollama /api/tags
  if (!connected) {
    try {
      const tagRes = await fetchWithTimeout(endpoints.ollamaTagsUrl, { method: 'GET', headers }, 5000);
      if (tagRes.ok) {
        const tagData = (await tagRes.json().catch(() => ({}))) as {
          models?: { name?: string }[];
        };
        if (Array.isArray(tagData.models)) {
          availableModels = tagData.models.map((m) => String(m?.name || '').trim()).filter(Boolean);
        }
        connected = true;
        errorDetail = '';
      }
    } catch {
      // Keep original errorDetail
    }
  }

  const latencyMs = connected ? Date.now() - startedAt : null;
  const explicitModelRequested = Boolean(options?.model?.trim());
  let effectiveModel = model;
  let hasModel = connected && (availableModels.length === 0 || modelMatches(effectiveModel, availableModels));
  let autoSelectedFallback = false;

  // When no explicit model override was requested and the default model isn't installed on this host,
  // automatically fall back to the best installed Ollama model (e.g. qwen2.5-coder:3b on local dev).
  if (connected && !hasModel && !explicitModelRequested && availableModels.length > 0) {
    const picked = pickBestInstalledModel(availableModels);
    if (picked) {
      effectiveModel = picked;
      hasModel = true;
      autoSelectedFallback = true;
    }
  }

  const iconStatus: AiIconStatus = connected && hasModel ? 'green' : 'orange';

  let reason = '';
  if (!connected) {
    reason = `Cannot reach Nexa AI Model service at ${endpoints.modelsUrl}: ${errorDetail || 'Connection refused'}`;
  } else if (!hasModel) {
    reason = `Connected to Nexa AI service, but configured model "${model}" is not installed (available: ${availableModels.join(', ') || 'none'}).`;
  } else if (autoSelectedFallback) {
    reason = `Nexa AI Model connected — auto-selected "${effectiveModel}" in ${latencyMs}ms`;
  } else {
    reason = `Nexa AI Model connected (${effectiveModel}) in ${latencyMs}ms`;
  }

  const result: AiStatusResult = {
    connected: connected && hasModel,
    iconStatus,
    provider,
    model: effectiveModel,
    endpointUrl: endpoints.chatUrl,
    modelAvailable: hasModel,
    availableModels,
    latencyMs,
    reason,
    checkedAt,
  };

  if (!hasCustomOverride) {
    cachedDefaultStatus = { result, expiresAt: Date.now() + STATUS_CACHE_TTL_MS };
  }

  return result;
}

export async function runChatCompletion(params: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  override?: AiOverrideOptions;
}): Promise<AiCompletionResult> {
  const settings = resolveEffectiveSettings(params.override);
  const { provider, endpointUrl, apiKey } = settings;
  let model = settings.model;

  if (!endpointUrl) {
    throw new Error('Global AI endpoint is not configured on the server.');
  }

  // If caller didn't override model, use the resolved installed model discovered by checkAiStatus()
  if (!params.override?.model?.trim()) {
    const status = await checkAiStatus({
      endpointUrl: params.override?.endpointUrl,
      provider: params.override?.provider,
      apiKey: params.override?.apiKey,
    }).catch(() => null);
    if (status?.connected && status.model) {
      model = status.model;
    }
  }

  const endpoints = resolveAiEndpoints(endpointUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const maxTokens = Math.min(4096, Math.max(128, params.maxTokens || 1400));
  const temperature = params.temperature ?? config.ai.temperature;
  const startedAt = Date.now();

  const body = {
    model,
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
    temperature,
    max_tokens: maxTokens,
    stream: false,
  };

  let res: Response;
  try {
    res = await fetchWithTimeout(
      endpoints.chatUrl,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      },
      config.ai.timeoutMs,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('abort')) {
      throw new Error(`AI request timed out after ${Math.round(config.ai.timeoutMs / 1000)}s (model: ${model}).`);
    }
    throw new Error(`Failed to reach Ollama/AI service at ${endpoints.chatUrl}: ${msg}`);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `AI provider error (HTTP ${res.status}): ${errText.slice(0, 300) || res.statusText}`,
    );
  }

  const data = (await res.json()) as {
    model?: string;
    choices?: { message?: { content?: string }; text?: string }[];
    message?: { content?: string };
    response?: string;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };

  const content = (
    data.choices?.[0]?.message?.content ||
    data.choices?.[0]?.text ||
    data.message?.content ||
    data.response ||
    ''
  ).trim();

  if (!content) {
    throw new Error('AI provider returned an empty response.');
  }

  const promptTokens = Number(data.usage?.prompt_tokens || 0);
  const completionTokens = Number(data.usage?.completion_tokens || 0);
  const totalTokens = Number(data.usage?.total_tokens || promptTokens + completionTokens);

  return {
    content,
    model: data.model || model,
    provider,
    usage: { promptTokens, completionTokens, totalTokens },
    durationMs: Date.now() - startedAt,
  };
}

export async function enhanceCodingPrompt(params: {
  prompt: string;
  projectName?: string;
  style?: string;
  stackSummary?: string;
  customGoal?: string;
  override?: AiOverrideOptions;
}): Promise<AiCompletionResult> {
  const systemPrompt = [
    'You are a Principal Software Engineer refining a coding prompt for an AI coding assistant.',
    'STRICT RULES:',
    '1. Preserve every project requirement, stack choice, file path, acceptance criterion, constraint, and non-goal from the input.',
    '2. Do NOT invent new frameworks, databases, endpoints, or features that were not requested.',
    '3. Make instructions sharper, clearer, well-structured in clean Markdown, and directly actionable.',
    '4. Remove fluff and repetition while tightening wording for high signal-to-token ratio.',
    '5. Return ONLY the refined Markdown prompt — no preamble, no explanations outside the prompt.',
  ].join('\n');

  const userParts = [
    params.projectName ? `Project: ${params.projectName}` : '',
    params.style ? `Requested Style: ${params.style}` : '',
    params.stackSummary ? `Tech Stack: ${params.stackSummary}` : '',
    params.customGoal ? `Refinement Focus: ${params.customGoal}` : '',
    '',
    '=== DRAFT PROMPT TO REFINE ===',
    params.prompt.trim(),
  ].filter(Boolean);

  return runChatCompletion({
    systemPrompt,
    userPrompt: userParts.join('\n'),
    maxTokens: 2048,
    temperature: 0.2,
    override: params.override,
  });
}

export async function optimizePromptWithAi(params: {
  prompt: string;
  strategy: 'conservative' | 'balanced' | 'aggressive';
  targetModel?: string;
  override?: AiOverrideOptions;
}): Promise<AiCompletionResult> {
  const strategyGuidance: Record<'conservative' | 'balanced' | 'aggressive', string> = {
    conservative:
      'Make minimal, lossless edits: remove redundant filler words and duplicated lines while keeping full detail and wording structure.',
    balanced:
      'Significantly tighten prose into crisp bullet points and structured directives while preserving 100% of requirements, edge cases, constraints, and identifiers.',
    aggressive:
      'Compress into maximum-density technical directives (short bullets, compact tables/lists) with zero fluff while preserving every functional requirement, constraint, and acceptance criterion.',
  };

  const systemPrompt = [
    'You are an expert Prompt Token Optimizer.',
    `Optimization level: ${params.strategy.toUpperCase()} — ${strategyGuidance[params.strategy]}`,
    'STRICT RULES:',
    '1. Never drop acceptance criteria, technical constraints, exact filenames, API routes, numbers, or security rules.',
    '2. Never invent requirements not present in the original prompt.',
    '3. Output ONLY the optimized prompt text — no intro, no commentary, no markdown code fence wrapping the whole output.',
  ].join('\n');

  return runChatCompletion({
    systemPrompt,
    userPrompt: `Target model: ${params.targetModel || 'general'}\n\n=== ORIGINAL PROMPT ===\n${params.prompt.trim()}`,
    maxTokens: 2048,
    temperature: 0.15,
    override: params.override,
  });
}

function tryExtractJsonObject<T>(raw: string): T | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function suggestWorkItemDetails(params: {
  kind: 'story' | 'feature' | 'bugfix';
  title: string;
  summary: string;
  projectName?: string;
  stackSummary?: string;
  existingCriteria?: string[];
  override?: AiOverrideOptions;
}): Promise<StorySuggestionResult> {
  const systemPrompt = [
    'You are a Senior Product & Engineering Analyst for Glider Prompt Studio.',
    'Given a work item (story, feature, or bugfix), generate concrete, testable acceptance criteria and concise engineering scoping notes.',
    'Use ONLY facts supported by the input and project stack; do not invent unrelated product features.',
    'Respond with ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "refinedSummary": "1-3 concise sentences refining the problem statement",',
    '  "acceptanceCriteria": ["Given/When/Then or verifiable bullet 1", "bullet 2", "... (4 to 6 items)"],',
    '  "impactedAreas": "comma-separated likely modules/layers",',
    '  "technicalConstraints": "concise non-functional or compatibility constraints",',
    '  "nonGoals": "concise out-of-scope boundaries"',
    '}',
  ].join('\n');

  const userPrompt = [
    `Work Item Kind: ${params.kind}`,
    params.projectName ? `Project: ${params.projectName}` : '',
    params.stackSummary ? `Stack: ${params.stackSummary}` : '',
    `Title: ${params.title || '(untitled)'}`,
    `Summary: ${params.summary || '(none provided)'}`,
    params.existingCriteria?.length
      ? `Existing Criteria (do not duplicate):\n- ${params.existingCriteria.join('\n- ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const completion = await runChatCompletion({
    systemPrompt,
    userPrompt,
    maxTokens: 900,
    temperature: 0.25,
    override: params.override,
  });

  const parsed = tryExtractJsonObject<{
    refinedSummary?: string;
    acceptanceCriteria?: unknown;
    impactedAreas?: string;
    technicalConstraints?: string;
    nonGoals?: string;
  }>(completion.content);

  let criteria: string[] = [];
  if (parsed && Array.isArray(parsed.acceptanceCriteria)) {
    criteria = parsed.acceptanceCriteria.map((c) => String(c || '').trim()).filter(Boolean);
  } else {
    // Graceful fallback if small local model emitted bulleted text instead of JSON
    criteria = completion.content
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 8 && !line.startsWith('{') && !line.startsWith('}'))
      .slice(0, 6);
  }

  return {
    refinedSummary: parsed?.refinedSummary ? String(parsed.refinedSummary).trim() : undefined,
    acceptanceCriteria: criteria,
    impactedAreas: parsed?.impactedAreas ? String(parsed.impactedAreas).trim() : undefined,
    technicalConstraints: parsed?.technicalConstraints ? String(parsed.technicalConstraints).trim() : undefined,
    nonGoals: parsed?.nonGoals ? String(parsed.nonGoals).trim() : undefined,
    model: completion.model,
    usage: completion.usage,
    durationMs: completion.durationMs,
  };
}

export async function brainstormWithAi(params: {
  title: string;
  notes: string;
  projectName?: string;
  stackSummary?: string;
  override?: AiOverrideOptions;
}): Promise<BrainstormIdeaResult> {
  const systemPrompt = [
    'You are a Principal Architect & Product Strategist inside Glider Brainstorm Studio.',
    'Turn the user\'s raw idea into 2-4 concrete, well-scoped engineering stories and key trade-offs.',
    'Respond with ONLY a valid JSON object matching this exact schema:',
    '{',
    '  "refinedTitle": "crisp initiative title",',
    '  "refinedSummary": "2-sentence scope summary",',
    '  "stories": [',
    '    { "title": "short story title", "summary": "concise user/system value", "acceptanceCriteria": ["verifiable criterion 1", "verifiable criterion 2"] }',
    '  ],',
    '  "tradeoffs": ["trade-off or risk 1", "trade-off or risk 2"]',
    '}',
  ].join('\n');

  const userPrompt = [
    params.projectName ? `Project: ${params.projectName}` : '',
    params.stackSummary ? `Tech Stack: ${params.stackSummary}` : '',
    `Idea Title: ${params.title}`,
    `Notes / Goals: ${params.notes || '(none)'}`,
  ]
    .filter(Boolean)
    .join('\n');

  const completion = await runChatCompletion({
    systemPrompt,
    userPrompt,
    maxTokens: 1100,
    temperature: 0.3,
    override: params.override,
  });

  const parsed = tryExtractJsonObject<{
    refinedTitle?: string;
    refinedSummary?: string;
    stories?: { title?: string; summary?: string; acceptanceCriteria?: unknown }[];
    tradeoffs?: unknown;
  }>(completion.content);

  const stories = Array.isArray(parsed?.stories)
    ? parsed.stories
        .map((s) => ({
          title: String(s?.title || '').trim(),
          summary: String(s?.summary || '').trim(),
          acceptanceCriteria: Array.isArray(s?.acceptanceCriteria)
            ? s.acceptanceCriteria.map((a) => String(a || '').trim()).filter(Boolean)
            : [],
        }))
        .filter((s) => s.title)
    : [];

  const tradeoffs = Array.isArray(parsed?.tradeoffs)
    ? parsed.tradeoffs.map((t) => String(t || '').trim()).filter(Boolean)
    : [];

  return {
    refinedTitle: parsed?.refinedTitle?.trim() || params.title.trim(),
    refinedSummary: parsed?.refinedSummary?.trim() || completion.content.slice(0, 600),
    stories:
      stories.length > 0
        ? stories
        : [
            {
              title: params.title.trim(),
              summary: parsed?.refinedSummary?.trim() || params.notes.trim() || completion.content.slice(0, 400),
              acceptanceCriteria: [],
            },
          ],
    tradeoffs,
    model: completion.model,
    usage: completion.usage,
    durationMs: completion.durationMs,
  };
}
