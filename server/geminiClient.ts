import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';

let cachedAi: GoogleGenAI | null = null;

export class GeminiServiceError extends Error {
  status: number;
  temporaryUnavailable: boolean;

  constructor(message: string, status = 500, temporaryUnavailable = false) {
    super(message);
    this.name = 'GeminiServiceError';
    this.status = status;
    this.temporaryUnavailable = temporaryUnavailable;
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured in the server environment.',
      503,
      true
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();
  const statusProp =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  if (
    statusProp === 503 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('service unavailable')
  ) {
    return new GeminiServiceError(
      'The AI service is temporarily unavailable (HTTP 503). Please try again in a few moments.',
      503,
      true
    );
  }

  if (statusProp === 429 || lower.includes('429') || lower.includes('resource_exhausted')) {
    return new GeminiServiceError(
      'The AI service is temporarily busy due to rate limits. Please wait a moment and try again.',
      429,
      true
    );
  }

  if (
    statusProp === 401 ||
    statusProp === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    return new GeminiServiceError(
      'AI authentication failed on the server. Please verify GEMINI_API_KEY in Settings > Secrets.',
      502,
      false
    );
  }

  if (statusProp === 404 || lower.includes('not_found')) {
    return new GeminiServiceError(
      'Configured Gemini model is unavailable. Please verify model configuration.',
      502,
      false
    );
  }

  return new GeminiServiceError(
    rawMsg || 'An unexpected error occurred while contacting the AI service.',
    500,
    false
  );
}

function isRetryable(classified: GeminiServiceError): boolean {
  return classified.status === 503 || classified.status === 429;
}

const TEXT_MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  maxRetries?: number;
}): Promise<T> {
  const ai = getGeminiClient();
  const maxRetries = params.maxRetries ?? 1;
  let lastError: GeminiServiceError | null = null;

  for (const model of TEXT_MODEL_CANDIDATES) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: params.prompt,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });
        const text = (response.text ?? '').trim();
        if (!text) {
          throw new GeminiServiceError('Gemini returned an empty structured response.', 502, false);
        }
        return JSON.parse(text) as T;
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;
        if (!isRetryable(classified)) {
          throw classified;
        }
        if (attempt < maxRetries) {
          const delayMs = 600 * (attempt + 1) + Math.floor(Math.random() * 200);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
  }

  throw lastError ?? new GeminiServiceError('AI orchestration failed.', 500, false);
}

export async function generateChatResponse(params: {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  maxRetries?: number;
}): Promise<string> {
  const ai = getGeminiClient();
  const maxRetries = params.maxRetries ?? 1;
  let lastError: GeminiServiceError | null = null;

  for (const model of TEXT_MODEL_CANDIDATES) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });
        const reply = (response.text ?? '').trim();
        if (!reply) {
          throw new GeminiServiceError('Pip did not receive a complete response.', 502, false);
        }
        return reply;
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;
        if (!isRetryable(classified)) {
          throw classified;
        }
        if (attempt < maxRetries) {
          const delayMs = 600 * (attempt + 1) + Math.floor(Math.random() * 200);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
  }

  throw lastError ?? new GeminiServiceError('Pip could not respond right now.', 500, false);
}
