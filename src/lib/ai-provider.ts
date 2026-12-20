import { GoogleGenAI } from '@google/genai';
import type { ProposedAiAction } from '../db/schema.ts';

export type AiResponseMode = 'quick' | 'smart' | 'deep';

export const PRIMARY_AI_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_AI_MODEL = 'gemini-helium';
export const RECENT_HISTORY_WINDOW = 12;
export const COMPACTION_THRESHOLD = 18;
export const GEMINI_INPUT_TOKEN_LIMIT = 1_048_576;
export const GEMINI_OUTPUT_TOKEN_LIMIT = 65_536;
export const CONTEXT_SOFT_TOKEN_BUDGET = 36_000;
export const STREAM_REQUEST_TIMEOUT_MS = 45_000;

export const CONTEXT_LIMITS = {
  primaryModel: PRIMARY_AI_MODEL,
  fallbackModel: FALLBACK_AI_MODEL,
  inputTokenLimit: GEMINI_INPUT_TOKEN_LIMIT,
  outputTokenLimit: GEMINI_OUTPUT_TOKEN_LIMIT,
  softTokenBudget: CONTEXT_SOFT_TOKEN_BUDGET,
  recentHistoryWindow: RECENT_HISTORY_WINDOW,
  compactionThreshold: COMPACTION_THRESHOLD,
} as const;

export interface AiMetricSample {
  timestamp: string;
  model: string;
  mode: AiResponseMode;
  endpoint: 'chat' | 'health' | 'briefing' | 'other';
  ttftMs: number | null;
  totalMs: number;
  backendPrepMs: number;
  ok: boolean;
  errorCode: string | null;
}

const MAX_METRIC_SAMPLES = 40;
const metricState = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  rateLimitErrors: 0,
  samples: [] as AiMetricSample[],
};

export function recordAiMetric(sample: AiMetricSample): void {
  metricState.totalRequests += 1;
  if (sample.ok) {
    metricState.successfulRequests += 1;
  } else {
    metricState.failedRequests += 1;
    if (sample.errorCode === 'RATE_LIMITED' || sample.errorCode === 'QUOTA_EXHAUSTED') {
      metricState.rateLimitErrors += 1;
    }
  }
  metricState.samples.push(sample);
  if (metricState.samples.length > MAX_METRIC_SAMPLES) {
    metricState.samples.shift();
  }
}

export function getAiPerformanceStats() {
  const okSamples = metricState.samples.filter((s) => s.ok);
  const ttftVals = okSamples.map((s) => s.ttftMs).filter((v): v is number => v !== null && v >= 0);
  const totalVals = okSamples.map((s) => s.totalMs).filter((v) => v >= 0);
  const prepVals = okSamples.map((s) => s.backendPrepMs).filter((v) => v >= 0);
  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
  const last = metricState.samples[metricState.samples.length - 1] ?? null;

  return {
    primaryModel: PRIMARY_AI_MODEL,
    fallbackModel: FALLBACK_AI_MODEL,
    totalRequests: metricState.totalRequests,
    successfulRequests: metricState.successfulRequests,
    failedRequests: metricState.failedRequests,
    rateLimitErrors: metricState.rateLimitErrors,
    avgTtftMs: avg(ttftVals),
    avgTotalMs: avg(totalVals),
    avgBackendPrepMs: avg(prepVals),
    lastTtftMs: last?.ttftMs ?? null,
    lastTotalMs: last?.totalMs ?? null,
    lastBackendPrepMs: last?.backendPrepMs ?? null,
    recentSamples: metricState.samples.slice(-12),
  };
}

export interface AiAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
}

export type AiErrorCode =
  | 'MISSING_API_KEY'
  | 'API_KEY_INVALID'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMITED'
  | 'CONTEXT_OVERFLOW'
  | 'MODEL_ERROR';

export class AiApiError extends Error {
  status: number;
  code: AiErrorCode;
  retryable: boolean;

  constructor(message: string, status: number, code: AiErrorCode, retryable: boolean) {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface AiUserContext {
  displayName: string;
  persona: string;
  timezone: string;
  tasksCompletedToday: number;
  tasksCompletedThisWeek: number;
  pendingTasksToday: Array<{ title: string; priority: string; dueDate: string | null; dueTime: string | null }>;
  memories: Array<{ category: string; content: string }>;
  pendingTasks: Array<{ title: string; priority: string; dueDate: string | null; dueTime: string | null }>;
  upcomingReminders: Array<{ title: string; remindAt: string; recurring: string }>;
  overdueReminders: Array<{ title: string; remindAt: string }>;
  alarms: Array<{ label: string; hour: number; minute: number; repeatDays: number[]; enabled: boolean; sound: string }>;
  todayEvents: Array<{ title: string; eventDate: string; startTime: string }>;
  activeHabits: Array<{ title: string; streak: number }>;
  studySubjects: Array<{ title: string; progressPercent: number }>;
}

export interface AiChatRequest {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  mode?: AiResponseMode;
  previousInteractionId?: string | null;
  contextSummary?: string | null;
  summaryMessageCount?: number;
  attachment?: AiAttachment | null;
  context: AiUserContext;
  currentDateIso: string;
  signal?: AbortSignal;
  /** Optional specialized system instruction override (e.g. Health Centre AI) */
  extraSystemDirective?: string;
  /** Disable STARKCORE action tools (e.g. Health Centre AI or pure Q&A) */
  disableTools?: boolean;
  /** Skip operational task/alarm snapshot when caller provides domain context */
  skipOperationalContext?: boolean;
  /** Measured backend prep duration before invoking provider */
  backendPrepMs?: number;
  endpointLabel?: 'chat' | 'health' | 'briefing' | 'other';
}

export interface AiStreamMetrics {
  ttftMs: number | null;
  totalMs: number;
  backendPrepMs: number;
  compacted: boolean;
  toolsAttached: boolean;
  thinkingLevel: string;
}

export interface AiContextStats {
  totalMessages: number;
  summarizedMessages: number;
  memoryCount: number;
  retrievedHistoryCount: number;
  inputTokenLimit: number;
  estimatedContextTokens: number;
}

export interface AiChatResponse {
  reply: string;
  interactionId: string | null;
  modelUsed: string;
  fallbackUsed: boolean;
  proposedActions: ProposedAiAction[];
  citations: Array<{ title?: string; url: string }>;
  contextSummary?: string | null;
  summaryMessageCount?: number;
  metrics?: AiStreamMetrics;
  contextStats?: AiContextStats;
}

export interface AiStreamCallbacks {
  onStatus?: (status: 'thinking' | 'reasoning' | 'tool', label: string) => void;
  onDelta?: (text: string) => void;
  onActions?: (actions: ProposedAiAction[]) => void;
}

export interface AiQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiProvider {
  name: string;
  chat(req: AiChatRequest): Promise<AiChatResponse>;
  streamChat(req: AiChatRequest, callbacks: AiStreamCallbacks): Promise<AiChatResponse>;
  generateBriefing(context: AiUserContext, currentDateIso: string): Promise<string>;
  generateQuiz(subjectTitle: string, notes: string): Promise<AiQuizQuestion[]>;
  researchAndSummarize(params: {
    prompt: string;
    attachment?: AiAttachment | null;
    useWebSearch?: boolean;
  }): Promise<{ summary: string; sources: Array<{ title?: string; url: string }> }>;
  draftEmail(params: {
    recipient: string;
    subject: string;
    keyPoints: string;
    tone: string;
  }): Promise<{ subject: string; body: string }>;
}

export function normalizeMode(input: unknown): AiResponseMode {
  if (input === 'quick' || input === 'deep' || input === 'smart') return input;
  return 'smart';
}

const ACTION_INTENT_REGEX =
  /\b(task|tasks|todo|to-do|mission|missions|alarm|alarms|wake|timer|remind|reminder|reminders|schedule|calendar|event|events|meeting|habit|habits|streak|note|notes|save|remember|memory|memories|add|create|set|book|cancel|log|track|notify|alert)\b/i;

const COMPLEX_REASONING_REGEX =
  /\b(code|debug|bug|error|exception|stack|java|python|c\+\+|javascript|typescript|html|css|sql|algorithm|complexity|big-o|math|solve|calculate|equation|proof|derivative|integral|compare|architect|design|system|optimize|refactor|step by step|explain why|how does|trade-?off|analyze|analysis|plan|roadmap|essay|tutorial|difference between)\b/i;

const OPERATIONAL_QUERY_REGEX =
  /\b(task|tasks|todo|mission|alarm|wake|remind|reminder|schedule|calendar|event|meeting|habit|streak|study|progress|today|tomorrow|week|pending|overdue|busy|free|briefing|plan my day|my day|my goals)\b/i;

export function needsActionTools(message: string, disableTools?: boolean): boolean {
  if (disableTools) return false;
  return ACTION_INTENT_REGEX.test(message);
}

function getThinkingLevelForMode(
  mode: AiResponseMode,
  model: string,
  message: string = '',
): 'minimal' | 'low' | 'medium' {
  if (model === PRIMARY_AI_MODEL) {
    if (mode === 'quick') return 'minimal';
    if (mode === 'deep') return 'medium';
    // In smart mode, use minimal (~0.7s TTFT) for everyday/simple messages and low (~0.9-1.5s) for coding/math/reasoning
    return COMPLEX_REASONING_REGEX.test(message) || message.length > 220 ? 'low' : 'minimal';
  }
  switch (mode) {
    case 'quick':
      return 'minimal';
    case 'deep':
      return 'medium';
    case 'smart':
    default:
      return 'low';
  }
}

function combineSignals(userSignal?: AbortSignal, timeoutMs: number = STREAM_REQUEST_TIMEOUT_MS): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('AI request timed out. Please retry.'));
  }, timeoutMs);
  const onUserAbort = () => controller.abort(userSignal?.reason);
  if (userSignal) {
    if (userSignal.aborted) {
      clearTimeout(timer);
      controller.abort(userSignal.reason);
    } else {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (userSignal) userSignal.removeEventListener('abort', onUserAbort);
    },
  };
}

function getModeDirective(mode: AiResponseMode): string {
  switch (mode) {
    case 'quick':
      return 'RESPONSE MODE: QUICK. Give a crisp, direct, concise answer right away (typically 1-4 sentences or tight bullets). Skip fluff while staying accurate.';
    case 'deep':
      return 'RESPONSE MODE: DEEP. Provide a thorough, well-structured, deeply reasoned explanation. Break complex concepts down step by step, include concrete examples, edge cases, complexity/tradeoffs when relevant, and complete runnable code where helpful.';
    case 'smart':
    default:
      return 'RESPONSE MODE: SMART. Give balanced, natural, intelligent answers sized to the question—brief for simple questions, richer with examples and steps for complex ones.';
  }
}

function getPersonaDirective(persona: string): string {
  switch (persona) {
    case 'friday':
      return 'Your persona is F.R.I.D.A.Y. inside STARKCORE: agile, warm, sharp, and naturally conversational.';
    case 'shuri':
      return 'Your persona is Shuri-inspired Wakandan Labs Intelligence: brilliant, inventive, crisp, encouraging, and deeply analytical.';
    case 'jarvis':
    default:
      return 'Your persona is J.A.R.V.I.S. inside STARKCORE: sharp, calm, genuinely intelligent, approachable, and effortlessly capable.';
  }
}

const ACTION_TOOLS = [
  {
    type: 'function' as const,
    name: 'propose_create_task',
    description:
      'Propose creating a task in Mission Control. Use ONLY when the user explicitly asks to add/create a task, to-do, or mission.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short actionable task title' },
        description: { type: 'string', description: 'Optional context or details' },
        priority: { type: 'string', description: 'One of: critical, high, medium, low' },
        category: { type: 'string', description: 'Category such as mission, work, fitness, study, finance, personal' },
        dueDate: { type: 'string', description: 'YYYY-MM-DD date string if specified' },
        dueTime: { type: 'string', description: 'HH:MM 24-hour time string if specified' },
        recurring: { type: 'string', description: 'One of: none, daily, weekly, monthly' },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_create_alarm',
    description:
      'Propose creating a Stark Alarm (ringing sound alert) for a specific hour and minute with optional repeat days. Use ONLY when the user asks to set an alarm or wake-up call.',
    parameters: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Short alarm name (e.g. Morning Calibration, Study Start)' },
        hour: { type: 'integer', description: 'Hour in 24-hour format (0-23)' },
        minute: { type: 'integer', description: 'Minute (0-59)' },
        repeatDays: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Optional weekday numbers (0=Sun, 1=Mon, ..., 6=Sat). Empty array for one-time alarm.',
        },
        sound: {
          type: 'string',
          description: 'Optional alarm tone: arc_chime, repulsor_pulse, jarvis_tone, classic_bell',
        },
      },
      required: ['label', 'hour', 'minute'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_schedule_reminder',
    description:
      'Propose scheduling a reminder notification for a specific date and time. Use ONLY when the user asks to be reminded about something. Extract the exact local YYYY-MM-DDTHH:MM time accurately.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'What to remind the user about' },
        description: { type: 'string', description: 'Optional extra details or notes for the reminder' },
        remindAt: {
          type: 'string',
          description: 'Local datetime string YYYY-MM-DDTHH:MM (24-hour format, using user local date/time)',
        },
        recurring: { type: 'string', description: 'One of: none, daily, weekly, custom' },
        recurrenceDays: {
          type: 'array',
          items: { type: 'integer' },
          description: 'When recurring is custom, weekday numbers (0=Sun..6=Sat).',
        },
      },
      required: ['title', 'remindAt'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_add_calendar_event',
    description:
      'Propose adding an event or time block to the Calendar.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Event title' },
        eventDate: { type: 'string', description: 'YYYY-MM-DD date string' },
        startTime: { type: 'string', description: 'HH:MM 24-hour start time' },
        endTime: { type: 'string', description: 'Optional HH:MM 24-hour end time' },
        category: { type: 'string', description: 'Category such as command, fitness, study, meeting, personal' },
        notes: { type: 'string', description: 'Optional event notes' },
      },
      required: ['title', 'eventDate', 'startTime'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_create_habit',
    description: 'Propose adding a recurring habit to Habit Protocol.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Habit name' },
        frequency: { type: 'string', description: 'daily or weekly' },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_save_note',
    description: 'Propose saving a research note or knowledge brief into Stark Notes.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Note title' },
        content: { type: 'string', description: 'Note markdown or plain text body' },
        tags: { type: 'string', description: 'Comma-separated tags' },
      },
      required: ['title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_save_memory',
    description:
      'Propose saving a persistent user goal, preference, routine, or long-term plan to Personal AI Memory.',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'One of: goal, preference, routine, plan' },
        content: { type: 'string', description: 'Clear single-sentence memory to retain' },
      },
      required: ['category', 'content'],
    },
  },
];

function formatHourMinute(hour: unknown, minute: unknown): string {
  const h = Math.max(0, Math.min(23, Number(hour) || 0));
  const m = Math.max(0, Math.min(59, Number(minute) || 0));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatRepeatDays(days: unknown): string {
  if (!Array.isArray(days) || days.length === 0) return 'One-time';
  if (days.length === 7) return 'Every day';
  return days
    .map((d) => DAY_NAMES[Number(d)] ?? '')
    .filter(Boolean)
    .join(', ');
}

function mapToolCallToProposedAction(
  id: string,
  name: string,
  args: Record<string, unknown>,
): ProposedAiAction | null {
  switch (name) {
    case 'propose_create_task':
      return {
        id,
        type: 'create_task',
        summary: `Create task: "${String(args['title'] ?? 'Untitled task')}"${args['dueDate'] ? ` (due ${String(args['dueDate'])}${args['dueTime'] ? ` ${String(args['dueTime'])}` : ''})` : ''}`,
        payload: args,
      };
    case 'propose_create_alarm':
      return {
        id,
        type: 'create_alarm',
        summary: `Set alarm: "${String(args['label'] ?? 'Stark Alarm')}" for ${formatHourMinute(args['hour'], args['minute'])} (${formatRepeatDays(args['repeatDays'])})`,
        payload: {
          ...args,
          hour: Math.max(0, Math.min(23, Math.round(Number(args['hour']) || 0))),
          minute: Math.max(0, Math.min(59, Math.round(Number(args['minute']) || 0))),
          repeatDays: Array.isArray(args['repeatDays'])
            ? args['repeatDays'].map((d) => Number(d)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
            : [],
          sound: typeof args['sound'] === 'string' ? args['sound'] : 'arc_chime',
        },
      };
    case 'propose_schedule_reminder':
      return {
        id,
        type: 'schedule_reminder',
        summary: `Set reminder: "${String(args['title'] ?? 'Reminder')}" at ${String(args['remindAt'] ?? '')}${args['recurring'] && args['recurring'] !== 'none' ? ` (${String(args['recurring'])})` : ''}`,
        payload: args,
      };
    case 'propose_add_calendar_event':
      return {
        id,
        type: 'add_calendar_event',
        summary: `Schedule event: "${String(args['title'] ?? 'Event')}" on ${String(args['eventDate'] ?? '')} at ${String(args['startTime'] ?? '')}`,
        payload: args,
      };
    case 'propose_create_habit':
      return {
        id,
        type: 'create_habit',
        summary: `Add habit: "${String(args['title'] ?? 'Habit')}" (${String(args['frequency'] ?? 'daily')})`,
        payload: args,
      };
    case 'propose_save_note':
      return {
        id,
        type: 'save_note',
        summary: `Save intelligence note: "${String(args['title'] ?? 'Note')}"`,
        payload: args,
      };
    case 'propose_save_memory':
      return {
        id,
        type: 'save_memory',
        summary: `Save to AI Memory (${String(args['category'] ?? 'preference')}): "${String(args['content'] ?? '')}"`,
        payload: args,
      };
    default:
      return null;
  }
}

function extractErrorStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object') {
    const candidate =
      (err as { status?: unknown; statusCode?: unknown }).status ??
      (err as { statusCode?: unknown }).statusCode;
    if (typeof candidate === 'number') return candidate;
  }
  return undefined;
}

export function classifyAiError(err: unknown): AiApiError {
  if (err instanceof AiApiError) return err;
  const status = extractErrorStatus(err);
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('not configured') || (lower.includes('missing') && lower.includes('key'))) {
    return new AiApiError(
      'GEMINI_API_KEY is not configured yet. Add it in Settings > Secrets to enable live JARVIS responses.',
      503,
      'MISSING_API_KEY',
      false,
    );
  }
  if (
    status === 403 ||
    status === 401 ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return new AiApiError(
      'The configured GEMINI_API_KEY was rejected by the Gemini API. Verify your key in Settings > Secrets.',
      403,
      'API_KEY_INVALID',
      false,
    );
  }
  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    const isDailyQuota =
      lower.includes('per day') || lower.includes('daily') || lower.includes('exceeded your current quota');
    return new AiApiError(
      isDailyQuota
        ? 'The Gemini free-tier daily quota has been reached for available Flash models. Please try again later or upgrade your API tier in Settings > Secrets.'
        : 'Gemini free-tier rate limit reached momentarily. Please wait a few seconds and click Retry.',
      429,
      isDailyQuota ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED',
      true,
    );
  }
  if (
    lower.includes('token limit') ||
    lower.includes('context length') ||
    lower.includes('too many tokens') ||
    lower.includes('input exceeds') ||
    lower.includes('maximum number of tokens')
  ) {
    return new AiApiError(
      'This conversation exceeded the active context window. Compacting older turns and retrying with a summary.',
      400,
      'CONTEXT_OVERFLOW',
      true,
    );
  }
  if (status === 404 || lower.includes('not_found') || lower.includes('model not found')) {
    return new AiApiError(
      `Selected Gemini model is unavailable (${rawMessage}).`,
      404,
      'MODEL_ERROR',
      false,
    );
  }
  return new AiApiError(
    rawMessage || 'JARVIS encountered a temporary error reaching Gemini.',
    502,
    'MODEL_ERROR',
    true,
  );
}

function isQuotaOrRateError(err: unknown): boolean {
  const code = classifyAiError(err).code;
  return code === 'QUOTA_EXHAUSTED' || code === 'RATE_LIMITED';
}

function isExpiredInteractionError(err: unknown): boolean {
  const status = extractErrorStatus(err);
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (status === 404 || status === 400) {
    return (
      msg.includes('previous_interaction') ||
      (msg.includes('interaction') &&
        (msg.includes('not found') || msg.includes('expired') || msg.includes('invalid')))
    );
  }
  return false;
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err && typeof err === 'object') {
    const name = (err as { name?: string }).name;
    if (name === 'AbortError' || name === 'APIUserAbortError') return true;
  }
  return false;
}

async function runWithTransientRetry<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isAbortError(err, signal)) throw err;
    const classified = classifyAiError(err);
    if (classified.code === 'MODEL_ERROR' && classified.retryable) {
      await new Promise((r) => setTimeout(r, 450));
      if (signal?.aborted) throw err;
      try {
        return await fn();
      } catch (err2) {
        if (isAbortError(err2, signal)) throw err2;
        throw classifyAiError(err2);
      }
    }
    throw classified;
  }
}

async function createWithModelFallback<T>(
  runner: (model: string) => Promise<T>,
  preferredModel: string = PRIMARY_AI_MODEL,
  signal?: AbortSignal,
): Promise<{ result: T; modelUsed: string; fallbackUsed: boolean }> {
  try {
    const result = await runWithTransientRetry(() => runner(preferredModel), signal);
    return { result, modelUsed: preferredModel, fallbackUsed: false };
  } catch (err) {
    if (isAbortError(err, signal)) throw err;
    if (preferredModel !== FALLBACK_AI_MODEL && isQuotaOrRateError(err)) {
      console.warn(
        `[JARVIS] Model "${preferredModel}" hit rate/quota limit; falling back to free-tier "${FALLBACK_AI_MODEL}".`,
      );
      const result = await runWithTransientRetry(() => runner(FALLBACK_AI_MODEL), signal);
      return { result, modelUsed: FALLBACK_AI_MODEL, fallbackUsed: true };
    }
    throw classifyAiError(err);
  }
}

function extractOutputText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && typeof block.text === 'string' && block.text) {
          parts.push(block.text);
        }
      }
    }
  }
  return parts.join('');
}

let cachedClient: { key: string; instance: GoogleGenAI } | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiApiError(
      'GEMINI_API_KEY is not configured in environment secrets. Add it in Settings > Secrets to enable live JARVIS responses.',
      503,
      'MISSING_API_KEY',
      false,
    );
  }
  if (!cachedClient || cachedClient.key !== apiKey) {
    cachedClient = {
      key: apiKey,
      instance: new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }),
    };
  }
  return cachedClient.instance;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when', 'where',
  'which', 'your', 'about', 'into', 'will', 'would', 'could', 'should', 'there', 'their',
  'them', 'then', 'than', 'just', 'like', 'some', 'more', 'very', 'been', 'were', 'also',
  'make', 'tell', 'give', 'help', 'know', 'want', 'need', 'does', 'cant', 'dont', 'jarvis',
  'please', 'can', 'you', 'are', 'was', 'has', 'had', 'not', 'but', 'all', 'any', 'how',
]);

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function tokenizeForRetrieval(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9_+#.-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return Array.from(new Set(words)).slice(0, 18);
}

function selectRelevantMemories(
  memories: Array<{ category: string; content: string }>,
  query: string,
): Array<{ category: string; content: string }> {
  if (memories.length <= 24) return memories;
  const tokens = tokenizeForRetrieval(query);
  const scored = memories.map((m, idx) => {
    const lower = m.content.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) score += 3;
    }
    // Slight recency boost so newer preferences stay prioritized
    score += Math.max(0, 1 - idx / memories.length);
    return { m, score, idx };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const chosen: Array<{ category: string; content: string }> = [];
  let chars = 0;
  for (const item of scored) {
    if (chosen.length >= 40 || chars > 4000) break;
    chosen.push(item.m);
    chars += item.m.content.length + item.m.category.length + 6;
  }
  return chosen;
}

function retrieveRelevantHistory(
  olderHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  query: string,
  maxItems: number = 6,
): Array<{ index: number; role: 'user' | 'assistant'; content: string }> {
  if (olderHistory.length === 0) return [];
  const tokens = tokenizeForRetrieval(query);
  if (tokens.length === 0) return [];

  const scored: Array<{ index: number; role: 'user' | 'assistant'; content: string; score: number }> = [];
  for (let i = 0; i < olderHistory.length; i++) {
    const msg = olderHistory[i];
    const lower = msg.content.toLowerCase();
    let hits = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) hits += 1;
    }
    if (hits > 0) {
      scored.push({
        index: i + 1,
        role: msg.role,
        content: truncateMessage(msg.content.replace(/\s+/g, ' ').trim(), 380),
        score: hits + (msg.role === 'user' ? 0.25 : 0),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.index - a.index);
  return scored
    .slice(0, maxItems)
    .sort((a, b) => a.index - b.index)
    .map(({ index, role, content }) => ({ index, role, content }));
}

function buildContextBlock(ctx: AiUserContext, currentDateIso: string, query: string = ''): string {
  const sections: string[] = [
    `Local time: ${currentDateIso} (${ctx.timezone}) | User: ${ctx.displayName}`,
    `Tasks: ${ctx.tasksCompletedToday} done today, ${ctx.tasksCompletedThisWeek} done this week, ${ctx.pendingTasks.length} pending`,
  ];

  if (ctx.pendingTasksToday.length > 0) {
    sections.push(
      'Pending today:\n' +
        ctx.pendingTasksToday
          .slice(0, 8)
          .map((t) => `- ${t.title} (${t.priority}${t.dueTime ? `, ${t.dueTime}` : ''})`)
          .join('\n'),
    );
  } else if (ctx.pendingTasks.length > 0) {
    sections.push(
      'Pending tasks:\n' +
        ctx.pendingTasks
          .slice(0, 8)
          .map(
            (t) =>
              `- ${t.title} (${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ''}${t.dueTime ? ` ${t.dueTime}` : ''})`,
          )
          .join('\n'),
    );
  }

  if (ctx.alarms.length > 0) {
    sections.push(
      'Alarms:\n' +
        ctx.alarms
          .slice(0, 8)
          .map(
            (a) =>
              `- ${a.label}: ${formatHourMinute(a.hour, a.minute)} (${formatRepeatDays(a.repeatDays)}, ${a.enabled ? 'ON' : 'OFF'})`,
          )
          .join('\n'),
    );
  }

  if (ctx.upcomingReminders.length > 0 || ctx.overdueReminders.length > 0) {
    const lines = [
      ...ctx.overdueReminders.slice(0, 5).map((r) => `- [OVERDUE] ${r.title} (${r.remindAt})`),
      ...ctx.upcomingReminders
        .slice(0, 6)
        .map((r) => `- ${r.title} at ${r.remindAt}${r.recurring !== 'none' ? ` (${r.recurring})` : ''}`),
    ];
    sections.push('Reminders:\n' + lines.join('\n'));
  }

  if (ctx.todayEvents.length > 0) {
    sections.push(
      'Calendar:\n' +
        ctx.todayEvents
          .slice(0, 6)
          .map((e) => `- ${e.title} (${e.eventDate} ${e.startTime})`)
          .join('\n'),
    );
  }

  if (ctx.activeHabits.length > 0) {
    sections.push(
      'Habits: ' + ctx.activeHabits.slice(0, 6).map((h) => `${h.title} (${h.streak}d)`).join(', '),
    );
  }

  if (ctx.studySubjects.length > 0) {
    sections.push(
      'Study: ' + ctx.studySubjects.slice(0, 6).map((s) => `${s.title} (${s.progressPercent}%)`).join(', '),
    );
  }

  if (ctx.memories.length > 0) {
    const relevantMemories = selectRelevantMemories(ctx.memories, query);
    sections.push(
      `Persistent long-term user memories (${relevantMemories.length} of ${ctx.memories.length}):\n` +
        relevantMemories
          .map((m) => `- [${m.category}] ${m.content}`)
          .join('\n'),
    );
  }

  return sections.join('\n');
}

function buildSystemInstruction(
  ctx: AiUserContext,
  currentDateIso: string,
  mode: AiResponseMode,
  query: string,
  contextSummary?: string | null,
  retrievedHistory?: Array<{ index: number; role: 'user' | 'assistant'; content: string }>,
  options?: {
    toolsAttached?: boolean;
    extraSystemDirective?: string;
    skipOperationalContext?: boolean;
  },
): string {
  const includeOps =
    !options?.skipOperationalContext &&
    (options?.toolsAttached || OPERATIONAL_QUERY_REGEX.test(query));

  const parts = [
    getPersonaDirective(ctx.persona),
    getModeDirective(mode),
    [
      'Core intelligence & communication standards:',
      '- You are a highly capable, general-purpose conversational AI assistant inside STARKCORE.',
      '- Answer accurately across general knowledge, deep explanations, programming & debugging (Java, Python, C, C++, HTML, CSS, JavaScript, TypeScript, SQL, Bash), mathematics and step-by-step calculations, study/exam prep, writing, brainstorming, tutorials, planning, and everyday conversation.',
      '- Respond naturally and directly like a world-class personal assistant.',
      '- NEVER open with robotic filler such as "STARKCORE systems online", "Working on it", "Certainly, sir!", "Sir,", "As an AI", or repetitive greetings. Start straight with the answer.',
      '- Follow conversational references, constraints, and instructions from prior turns accurately.',
      '- Explain complex concepts clearly using intuition first, practical examples, clean Markdown headings/bullets, and fenced code blocks with language tags (```java, ```python, ```cpp, ```ts, etc.).',
      '- Double-check arithmetic, units, code edge cases, and logical steps before answering.',
      '- Ask a concise clarifying question only when missing details truly prevent a good answer.',
      '- Never fabricate facts, APIs, personal records, tasks, alarms, or medical readings; state uncertainty honestly when needed.',
    ].join('\n'),
  ];

  if (options?.extraSystemDirective) {
    parts.push(options.extraSystemDirective);
  }

  if (options?.toolsAttached) {
    parts.push(
      'STARKCORE action confirmation rule: When the user explicitly asks to create a task, set an alarm, schedule a reminder, add a calendar event, create a habit, save a note, or save a personal memory, call the matching propose_* tool(s) with the user\'s local date/time. Never claim an action is already saved—ask the user to review and click Confirm & Execute.',
    );
  }

  if (includeOps) {
    parts.push(
      'Live STARKCORE snapshot (only cite what is actually listed here):\n' +
        buildContextBlock(ctx, currentDateIso, query),
    );
  } else if (!options?.skipOperationalContext) {
    const compactLines = [`Local time: ${currentDateIso} (${ctx.timezone}) | User: ${ctx.displayName}`];
    if (ctx.memories.length > 0) {
      const relevantMemories = selectRelevantMemories(ctx.memories, query).slice(0, 12);
      compactLines.push(
        'Relevant user memories:\n' + relevantMemories.map((m) => `- [${m.category}] ${m.content}`).join('\n'),
      );
    }
    parts.push(compactLines.join('\n'));
  }

  if (contextSummary && contextSummary.trim()) {
    parts.push(`Rolling summary of earlier turns in this conversation:\n${contextSummary.trim()}`);
  }

  if (retrievedHistory && retrievedHistory.length > 0) {
    parts.push(
      'Relevant excerpts retrieved from earlier in this conversation:\n' +
        retrievedHistory
          .map((item) => `- [Turn #${item.index}, ${item.role === 'user' ? 'User' : 'JARVIS'}]: ${item.content}`)
          .join('\n'),
    );
  }

  return parts.join('\n\n');
}

function truncateMessage(content: string, maxChars: number): string {
  if (content.length <= maxChars) return content;
  return content.slice(0, maxChars) + '…';
}

async function compactOlderMessages(
  ai: GoogleGenAI,
  olderMessages: Array<{ role: 'user' | 'assistant'; content: string }>,
  existingSummary: string | null,
): Promise<string | null> {
  if (olderMessages.length === 0) return existingSummary;
  const transcript = olderMessages
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${truncateMessage(m.content, 650)}`)
    .join('\n');

  const prompt = [
    existingSummary ? `Previous summary:\n${existingSummary}` : '',
    `New earlier messages to fold in:\n${transcript}`,
    'Produce a compact bulleted memory summary (max 280 words) capturing key facts, user name/preferences, active goals, decisions made, code/architecture context, and open follow-ups. Preserve specific names, numbers, and choices verbatim. Omit filler.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const res = await ai.interactions.create({
      model: PRIMARY_AI_MODEL,
      system_instruction: 'Compress conversation history into accurate, factual bullet points. Never invent details.',
      input: prompt,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const text = extractOutputText(res).trim();
    return text || existingSummary;
  } catch (err) {
    console.warn('[JARVIS] Context compaction skipped:', err instanceof Error ? err.message : err);
    // Deterministic compact fallback if compaction API fails
    const snippet = olderMessages
      .slice(-4)
      .map((m) => `- ${m.role === 'user' ? 'User' : 'JARVIS'}: ${truncateMessage(m.content.replace(/\s+/g, ' '), 120)}`)
      .join('\n');
    return existingSummary ? `${existingSummary}\n${snippet}`.slice(-900) : snippet;
  }
}

export async function runBackgroundCompaction(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  existingSummary: string | null;
  summaryMessageCount: number;
}): Promise<{ contextSummary: string; summaryMessageCount: number } | null> {
  const total = params.history.length;
  const cutoff = Math.max(0, total - RECENT_HISTORY_WINDOW);
  if (total < COMPACTION_THRESHOLD || cutoff - params.summaryMessageCount < 4) {
    return null;
  }
  const ai = getClient();
  const unsummarizedOlder = params.history.slice(params.summaryMessageCount, cutoff).slice(-28);
  const updated = await compactOlderMessages(ai, unsummarizedOlder, params.existingSummary);
  if (!updated) return null;
  return { contextSummary: updated, summaryMessageCount: cutoff };
}

function buildReplayPrompt(
  recentHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  latestMessage: string,
  contextSummary?: string | null,
): string {
  const parts: string[] = [];
  if (contextSummary && contextSummary.trim()) {
    parts.push(`Earlier conversation summary:\n${contextSummary.trim()}`);
  }
  if (recentHistory.length > 0) {
    parts.push(
      'Recent messages:\n' +
        recentHistory
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${truncateMessage(m.content, 1600)}`)
          .join('\n\n'),
    );
  }
  if (parts.length === 0) return latestMessage;
  parts.push(`Latest user message:\n${latestMessage}`);
  return parts.join('\n\n');
}

function buildInputPayload(
  promptText: string,
  attachment?: AiAttachment | null,
): string | Array<Record<string, unknown>> {
  if (!attachment) return promptText;
  const isImage = attachment.mimeType.startsWith('image/');
  return [
    {
      type: isImage ? 'image' : 'document',
      mime_type: attachment.mimeType,
      data: attachment.base64Data,
    },
    {
      type: 'text',
      text: `${promptText}\n\n[Attached file: ${attachment.name}]`,
    },
  ];
}

export class GeminiAiProvider implements AiProvider {
  name = 'gemini';

  private prepareFastContextWindow(
    req: AiChatRequest,
    forceTightWindow = false,
  ): {
    recentHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
    retrievedHistory: Array<{ index: number; role: 'user' | 'assistant'; content: string }>;
    contextSummary: string | null;
    summaryMessageCount: number;
  } {
    const contextSummary = req.contextSummary ?? null;
    const summaryMessageCount = Math.min(req.summaryMessageCount ?? 0, req.history.length);
    const windowSize = forceTightWindow ? 6 : RECENT_HISTORY_WINDOW;
    const cutoff = Math.max(0, req.history.length - windowSize);

    const recentHistory = req.history.slice(-windowSize);
    const olderHistory = req.history.slice(0, cutoff);
    const retrievedHistory = retrieveRelevantHistory(olderHistory, req.message, forceTightWindow ? 3 : 5);

    let trimmedRecent = recentHistory;
    let tokenSum = trimmedRecent.reduce((acc, m) => acc + estimateTokens(m.content), 0);
    const budget = forceTightWindow ? 12_000 : CONTEXT_SOFT_TOKEN_BUDGET;
    while (trimmedRecent.length > 2 && tokenSum > budget) {
      tokenSum -= estimateTokens(trimmedRecent[0].content);
      trimmedRecent = trimmedRecent.slice(1);
    }

    return {
      recentHistory: trimmedRecent,
      retrievedHistory,
      contextSummary,
      summaryMessageCount,
    };
  }

  private async consumeStream(
    stream: AsyncIterable<unknown>,
    callbacks: AiStreamCallbacks,
    startTime: number,
    state: {
      ttftMs: number | null;
      fullText: string;
      interactionId: string | null;
      functionCalls: Array<{ id?: string; name: string; arguments?: Record<string, unknown> }>;
      emittedAnyText: boolean;
      thoughtEmitted: boolean;
    },
    signal?: AbortSignal,
  ): Promise<void> {
    for await (const rawEvent of stream) {
      if (signal?.aborted) break;
      const event = rawEvent as {
        event_type?: string;
        interaction?: { id?: string };
        step?: { type?: string; id?: string; name?: string; arguments?: Record<string, unknown> };
        delta?: {
          type?: string;
          text?: string;
          id?: string;
          name?: string;
          arguments?: Record<string, unknown> | string;
        };
      };

      if (
        (event.event_type === 'interaction.created' || event.event_type === 'interaction.completed') &&
        event.interaction?.id
      ) {
        state.interactionId = event.interaction.id;
      } else if (event.event_type === 'step.start' && event.step) {
        if (event.step.type === 'thought' && !state.thoughtEmitted && !state.emittedAnyText) {
          state.thoughtEmitted = true;
          callbacks.onStatus?.('reasoning', 'Reasoning through your question...');
        } else if (event.step.type === 'function_call' && event.step.name) {
          callbacks.onStatus?.('tool', 'Preparing STARKCORE action confirmation...');
          state.functionCalls.push({
            id: event.step.id,
            name: event.step.name,
            arguments: event.step.arguments,
          });
        }
      } else if (event.event_type === 'step.delta' && event.delta) {
        if (event.delta.type === 'text' && event.delta.text) {
          if (state.ttftMs === null) {
            state.ttftMs = Date.now() - startTime;
          }
          state.emittedAnyText = true;
          state.fullText += event.delta.text;
          callbacks.onDelta?.(event.delta.text);
        } else if (event.delta.type === 'function_call' && event.delta.name) {
          const existing = state.functionCalls.find((c) => c.id && c.id === event.delta?.id);
          const parsedArgs =
            typeof event.delta.arguments === 'string'
              ? (() => {
                  try {
                    return JSON.parse(event.delta!.arguments as string) as Record<string, unknown>;
                  } catch {
                    return {};
                  }
                })()
              : event.delta.arguments ?? {};
          if (existing) {
            existing.arguments = parsedArgs;
          } else {
            state.functionCalls.push({
              id: event.delta.id,
              name: event.delta.name,
              arguments: parsedArgs,
            });
          }
        }
      } else if (event.event_type === 'step.stop' && event.step?.type === 'function_call' && event.step.name) {
        const existing = state.functionCalls.find((c) => c.id && c.id === event.step?.id);
        if (existing && event.step.arguments && Object.keys(event.step.arguments).length > 0) {
          existing.arguments = event.step.arguments;
        }
      }
    }
  }

  async streamChat(req: AiChatRequest, callbacks: AiStreamCallbacks): Promise<AiChatResponse> {
    const startTime = Date.now();
    const ai = getClient();
    const mode = normalizeMode(req.mode);
    const backendPrepMs = req.backendPrepMs ?? 0;
    const endpointLabel = req.endpointLabel ?? 'chat';
    const toolsAttached = needsActionTools(req.message, req.disableTools);
    const primaryThinking = getThinkingLevelForMode(mode, PRIMARY_AI_MODEL, req.message);

    const { signal, cleanup } = combineSignals(req.signal, STREAM_REQUEST_TIMEOUT_MS);

    // Zero blocking pre-stream API calls! Prepare context purely in memory (<1ms).
    const { recentHistory, retrievedHistory, contextSummary, summaryMessageCount } =
      this.prepareFastContextWindow(req);

    const systemInstruction = buildSystemInstruction(
      req.context,
      req.currentDateIso,
      mode,
      req.message,
      contextSummary,
      retrievedHistory,
      {
        toolsAttached,
        extraSystemDirective: req.extraSystemDirective,
        skipOperationalContext: req.skipOperationalContext,
      },
    );

    const replayPromptText = buildReplayPrompt(recentHistory, req.message, contextSummary);
    const estimatedContextTokens =
      estimateTokens(systemInstruction) + estimateTokens(replayPromptText);
    const contextStats: AiContextStats = {
      totalMessages: req.history.length + 1,
      summarizedMessages: summaryMessageCount,
      memoryCount: req.context.memories.length,
      retrievedHistoryCount: retrievedHistory.length,
      inputTokenLimit: GEMINI_INPUT_TOKEN_LIMIT,
      estimatedContextTokens,
    };

    // Only persist server-side interaction state & chain when action tools need a follow-up function_result round-trip.
    // Non-tool turns already send the compact PostgreSQL history window, summary, and retrieved context — using store: false saves ~1.5–2.2s per reply.
    const shouldChain =
      toolsAttached && Boolean(req.previousInteractionId) && retrievedHistory.length === 0 && !req.attachment;

    const state = {
      ttftMs: null as number | null,
      fullText: '',
      interactionId: null as string | null,
      functionCalls: [] as Array<{ id?: string; name: string; arguments?: Record<string, unknown> }>,
      emittedAnyText: false,
      thoughtEmitted: false,
    };

    const runStreamAttempt = async (
      model: string,
      useChainedId: boolean,
      overrideSystem?: string,
      overrideReplay?: string,
    ) => {
      const thinkingLevel = getThinkingLevelForMode(mode, model, req.message);
      const inputPayload = useChainedId
        ? buildInputPayload(req.message, req.attachment)
        : buildInputPayload(overrideReplay ?? replayPromptText, req.attachment);

      const stream = await ai.interactions.create({
        model,
        ...(useChainedId && req.previousInteractionId
          ? { previous_interaction_id: req.previousInteractionId }
          : {}),
        input: inputPayload as never,
        system_instruction: overrideSystem ?? systemInstruction,
        ...(toolsAttached ? { tools: ACTION_TOOLS } : {}),
        generation_config: { thinking_level: thinkingLevel },
        stream: true,
        store: toolsAttached,
      });

      await this.consumeStream(stream as AsyncIterable<unknown>, callbacks, startTime, state, signal);
    };

    let modelUsed = PRIMARY_AI_MODEL;
    let fallbackUsed = false;

    const executeTurn = async (useChainedId: boolean) => {
      try {
        await runStreamAttempt(PRIMARY_AI_MODEL, useChainedId);
        modelUsed = PRIMARY_AI_MODEL;
      } catch (err) {
        if (isAbortError(err, signal)) throw err;
        const classified = classifyAiError(err);
        if (!state.emittedAnyText && classified.code === 'CONTEXT_OVERFLOW') {
          callbacks.onStatus?.('reasoning', 'Compacting long conversation history...');
          const tight = this.prepareFastContextWindow(req, true);
          const tightSystem = buildSystemInstruction(
            req.context,
            req.currentDateIso,
            mode,
            req.message,
            tight.contextSummary,
            tight.retrievedHistory,
            {
              toolsAttached,
              extraSystemDirective: req.extraSystemDirective,
              skipOperationalContext: req.skipOperationalContext,
            },
          );
          const tightReplay = buildReplayPrompt(tight.recentHistory, req.message, tight.contextSummary);
          await runStreamAttempt(PRIMARY_AI_MODEL, false, tightSystem, tightReplay);
          modelUsed = PRIMARY_AI_MODEL;
          return;
        }
        if (!state.emittedAnyText && (isQuotaOrRateError(err) || classified.status === 404)) {
          console.warn(
            `[JARVIS] Streaming model "${PRIMARY_AI_MODEL}" hit ${classified.code}; falling back to "${FALLBACK_AI_MODEL}".`,
          );
          fallbackUsed = true;
          modelUsed = FALLBACK_AI_MODEL;
          await runStreamAttempt(FALLBACK_AI_MODEL, false);
        } else {
          throw err;
        }
      }
    };

    try {
      if (shouldChain) {
        try {
          await executeTurn(true);
        } catch (err) {
          if (isAbortError(err, req.signal)) {
            const totalMs = Date.now() - startTime;
            return {
              reply: state.fullText,
              interactionId: state.interactionId,
              modelUsed,
              fallbackUsed,
              proposedActions: [],
              citations: [],
              contextSummary,
              summaryMessageCount,
              metrics: { ttftMs: state.ttftMs, totalMs, backendPrepMs, compacted: false, toolsAttached, thinkingLevel: primaryThinking },
              contextStats,
            };
          }
          if (!state.emittedAnyText && isExpiredInteractionError(err)) {
            console.warn('[JARVIS] previous_interaction_id expired/invalid; replaying history.');
            state.functionCalls = [];
            await executeTurn(false);
          } else {
            throw classifyAiError(err);
          }
        }
      } else {
        try {
          await executeTurn(false);
        } catch (err) {
          if (isAbortError(err, req.signal)) {
            const totalMs = Date.now() - startTime;
            return {
              reply: state.fullText,
              interactionId: state.interactionId,
              modelUsed,
              fallbackUsed,
              proposedActions: [],
              citations: [],
              contextSummary,
              summaryMessageCount,
              metrics: { ttftMs: state.ttftMs, totalMs, backendPrepMs, compacted: false, toolsAttached, thinkingLevel: primaryThinking },
              contextStats,
            };
          }
          throw classifyAiError(err);
        }
      }

      const proposedActions: ProposedAiAction[] = [];
      if (!signal.aborted && toolsAttached && state.functionCalls.length > 0 && state.interactionId) {
        const resultSteps = state.functionCalls.map((call, idx) => {
          const callId = call.id ?? `action_${Date.now()}_${idx}`;
          const args = (call.arguments ?? {}) as Record<string, unknown>;
          const mapped = mapToolCallToProposedAction(callId, call.name, args);
          if (mapped) proposedActions.push(mapped);
          return {
            type: 'function_result' as const,
            call_id: callId,
            name: call.name,
            result: JSON.stringify({
              queuedForUserConfirmation: true,
              summary: mapped?.summary ?? call.name,
            }),
          };
        });

        if (proposedActions.length > 0) {
          callbacks.onActions?.(proposedActions);
        }

        const prevInteractionId = state.interactionId;
        const followUpStream = await ai.interactions.create({
          model: modelUsed,
          previous_interaction_id: prevInteractionId,
          input: resultSteps,
          system_instruction: systemInstruction,
          tools: ACTION_TOOLS,
          generation_config: { thinking_level: getThinkingLevelForMode(mode, modelUsed, req.message) },
          stream: true,
          store: true,
        });

        state.functionCalls = [];
        await this.consumeStream(followUpStream as AsyncIterable<unknown>, callbacks, startTime, state, signal);
        if (!state.fullText.trim() && proposedActions.length > 0) {
          const fallbackNote = `I prepared ${proposedActions.length} action(s) for your review. Click **Confirm & Execute** below to save them.`;
          state.fullText = fallbackNote;
          callbacks.onDelta?.(fallbackNote);
        }
      }

      const totalMs = Date.now() - startTime;
      recordAiMetric({
        timestamp: new Date().toISOString(),
        model: modelUsed,
        mode,
        endpoint: endpointLabel,
        ttftMs: state.ttftMs,
        totalMs,
        backendPrepMs,
        ok: true,
        errorCode: null,
      });

      const finalReply = state.fullText.trim() || (signal.aborted ? '' : 'Ready for your next question.');
      return {
        reply: finalReply,
        interactionId: state.interactionId,
        modelUsed,
        fallbackUsed,
        proposedActions,
        citations: [],
        contextSummary,
        summaryMessageCount,
        metrics: {
          ttftMs: state.ttftMs,
          totalMs,
          backendPrepMs,
          compacted: false,
          toolsAttached,
          thinkingLevel: primaryThinking,
        },
        contextStats,
      };
    } catch (err) {
      const classified = classifyAiError(err);
      recordAiMetric({
        timestamp: new Date().toISOString(),
        model: modelUsed,
        mode,
        endpoint: endpointLabel,
        ttftMs: state.ttftMs,
        totalMs: Date.now() - startTime,
        backendPrepMs,
        ok: false,
        errorCode: classified.code,
      });
      throw classified;
    } finally {
      cleanup();
    }
  }

  async chat(req: AiChatRequest): Promise<AiChatResponse> {
    return this.streamChat(req, {});
  }

  async generateBriefing(context: AiUserContext, currentDateIso: string): Promise<string> {
    const ai = getClient();
    const { result: interaction } = await createWithModelFallback((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          getPersonaDirective(context.persona) +
          ' Deliver a sharp, scannable Daily Mission Briefing with headings: Schedule Overview, Priority Missions, Alarms & Reminders, Discipline Targets, and Top 3 Priorities for Today.',
        input: `Generate today's Daily Mission Briefing based on this live data:\n\n${buildContextBlock(
          context,
          currentDateIso,
        )}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );
    return extractOutputText(interaction) || 'No briefing generated.';
  }

  async generateQuiz(subjectTitle: string, notes: string): Promise<AiQuizQuestion[]> {
    const ai = getClient();
    const { result: interaction } = await createWithModelFallback((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          'You are the Wakandan Knowledge Centre assessment engine. Generate 5 challenging, accurate multiple-choice quiz questions with clear explanations.',
        input: `Subject: ${subjectTitle}\nStudy Notes / Roadmap:\n${notes || 'General core concepts and practical mastery.'}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
      }),
    );
    const raw = extractOutputText(interaction).trim() || '[]';
    return JSON.parse(raw) as AiQuizQuestion[];
  }

  async researchAndSummarize(params: {
    prompt: string;
    attachment?: AiAttachment | null;
    useWebSearch?: boolean;
  }): Promise<{ summary: string; sources: Array<{ title?: string; url: string }> }> {
    const ai = getClient();
    const inputPayload = buildInputPayload(params.prompt, params.attachment);

    const { result: interaction } = await createWithModelFallback((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          'You are the Intelligence Centre research analyst. Provide a crisp executive summary, key takeaways, and actionable insights.',
        input: inputPayload as never,
        tools: params.useWebSearch ? [{ type: 'google_search' }] : undefined,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    );

    const sources: Array<{ title?: string; url: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    return {
      summary: extractOutputText(interaction) || 'No summary generated.',
      sources,
    };
  }

  async draftEmail(params: {
    recipient: string;
    subject: string;
    keyPoints: string;
    tone: string;
  }): Promise<{ subject: string; body: string }> {
    const ai = getClient();
    const { result: interaction } = await createWithModelFallback((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          'You are an executive communications assistant. Draft a polished, ready-to-send email.',
        input: `Recipient: ${params.recipient}\nTopic/Subject: ${params.subject}\nTone: ${params.tone}\nKey Points:\n${params.keyPoints}`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subject: { type: 'string' },
              body: { type: 'string' },
            },
            required: ['subject', 'body'],
          },
        },
      }),
    );
    const raw = extractOutputText(interaction).trim() || '{}';
    const parsed = JSON.parse(raw) as { subject?: string; body?: string };
    return {
      subject: parsed.subject || params.subject,
      body: parsed.body || '',
    };
  }
}

export const aiProvider: AiProvider = new GeminiAiProvider();
