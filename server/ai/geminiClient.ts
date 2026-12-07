import { GoogleGenAI } from '@google/genai';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { GEMINI_MODEL } from '../config.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

export class AiServiceError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Returns the shared server-side GoogleGenAI SDK client with required telemetry header.
 * Reads GEMINI_API_KEY exclusively from server process.env.
 */
function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiServiceError(
      'Gemini API key is not configured on the server. Please select or add an API key in Settings > Secrets.',
      503,
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return new AiServiceError(
      'Gemini API rejected the configured key. Please verify your API key in Settings > Secrets.',
      403,
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new AiServiceError(
      'Gemini API rate limit or quota reached. Wait a moment or check your billing/quota in Settings > Secrets.',
      429,
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new AiServiceError(
      `Configured Gemini model "${GEMINI_MODEL}" returned not found. Please check model availability.`,
      502,
    );
  }
  return new AiServiceError(`AI review service failed: ${msg}`, 502);
}

/**
 * Calls `ai.models.generateContent` with structured JSON config and exponential backoff retry
 * on transient failures. Never fabricates mock outputs on failure.
 */
export async function generateStructuredJson(params: {
  systemInstruction: string;
  contents: string;
  responseSchema: NonNullable<GenerateContentParameters['config']>['responseSchema'];
}): Promise<unknown> {
  const ai = getClient();
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response: GenerateContentResponse = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new AiServiceError('AI service returned an empty structured response.', 502);
      }
      return JSON.parse(text) as unknown;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('429') || msg.includes('fetch');
      if (isTransient && attempt < 2) {
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      throw classifyGeminiError(err);
    }
  }

  throw classifyGeminiError(lastError);
}
