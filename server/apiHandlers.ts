import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { runSwarmOrchestration, type SwarmRunInput } from './agents/swarmOrchestrator.ts';
import { askPipAssistant, type PipChatInput } from './agents/pipAssistant.ts';
import { fetchDistrictWeather } from './agents/weatherService.ts';
import { classifyGeminiError } from './geminiClient.ts';
import type { AgentName, LanguageCode, SahayaCase, Warehouse } from '../src/types/sahaya.ts';

export interface ApiResult<T = Record<string, unknown>> {
  status: number;
  body: T;
}

export async function handleHealth(): Promise<ApiResult> {
  return {
    status: 200,
    body: {
      status: 'ok',
      service: 'SAHAYA ONE',
      timestamp: new Date().toISOString(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      paymentMode: 'DEMO_QR_ONLY',
    },
  };
}

export async function handleWeatherCheck(rawBody: unknown): Promise<ApiResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      district?: unknown;
      state?: unknown;
      lat?: unknown;
      lng?: unknown;
    };
    const { district, state, lat, lng } = body;
    if (typeof district !== 'string' || typeof state !== 'string' || !district.trim() || !state.trim()) {
      return {
        status: 400,
        body: { error: 'Both district and state strings are required.' },
      };
    }
    const weather = await fetchDistrictWeather({
      district: district.trim().slice(0, 80),
      state: state.trim().slice(0, 80),
      lat: typeof lat === 'number' ? lat : undefined,
      lng: typeof lng === 'number' ? lng : undefined,
    });
    return { status: 200, body: { weather } };
  } catch (err) {
    return {
      status: 500,
      body: {
        error: err instanceof Error ? err.message : 'Weather lookup failed.',
      },
    };
  }
}

export async function handleAgentsRun(rawBody: unknown): Promise<ApiResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      targetCase?: SahayaCase;
      existingCases?: SwarmRunInput['existingCases'];
      warehouses?: Warehouse[];
      triggeredByUid?: unknown;
      agentSubset?: AgentName[];
    };
    const { targetCase, existingCases, warehouses, triggeredByUid, agentSubset } = body;
    if (!targetCase || typeof targetCase.id !== 'string' || typeof triggeredByUid !== 'string') {
      return {
        status: 400,
        body: { error: 'Valid targetCase and triggeredByUid are required.' },
      };
    }
    if (!Array.isArray(warehouses)) {
      return {
        status: 400,
        body: { error: 'warehouses array is required.' },
      };
    }

    const result = await runSwarmOrchestration({
      targetCase,
      existingCases: Array.isArray(existingCases) ? existingCases : [],
      warehouses,
      triggeredByUid,
      agentSubset: Array.isArray(agentSubset) ? agentSubset : undefined,
    });

    return { status: 200, body: result as unknown as Record<string, unknown> };
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('Swarm orchestration error:', classified.status, classified.message);
    return {
      status: classified.status,
      body: {
        error: classified.message,
        temporaryUnavailable: classified.temporaryUnavailable,
      },
    };
  }
}

export async function handlePipChat(rawBody: unknown): Promise<ApiResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      message?: unknown;
      language?: unknown;
      history?: unknown;
      contextSummary?: PipChatInput['contextSummary'];
    };
    const { message, language, history, contextSummary } = body;
    if (typeof message !== 'string' || !message.trim()) {
      return {
        status: 400,
        body: { error: 'A non-empty message is required.' },
      };
    }

    const safeContext =
      contextSummary && typeof contextSummary === 'object'
        ? {
            activeCasesCount:
              typeof contextSummary.activeCasesCount === 'number' ? contextSummary.activeCasesCount : 0,
            verifiedAssistanceCenters: Array.isArray(contextSummary.verifiedAssistanceCenters)
              ? contextSummary.verifiedAssistanceCenters
              : [],
            sampleCaseStatuses: Array.isArray(contextSummary.sampleCaseStatuses)
              ? contextSummary.sampleCaseStatuses
              : [],
          }
        : {
            activeCasesCount: 0,
            verifiedAssistanceCenters: [],
            sampleCaseStatuses: [],
          };

    const reply = await askPipAssistant({
      message: message.trim().slice(0, 1000),
      language: (typeof language === 'string' ? language : 'en') as LanguageCode,
      history: Array.isArray(history) ? (history as PipChatInput['history']) : [],
      contextSummary: safeContext,
    });

    return { status: 200, body: { reply } };
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('Pip assistant error:', classified.status, classified.message);
    return {
      status: classified.status,
      body: {
        error: classified.message,
        temporaryUnavailable: classified.temporaryUnavailable,
      },
    };
  }
}

export async function handleDemoQr(rawBody: unknown): Promise<ApiResult> {
  try {
    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
      campaignCode?: unknown;
      campaignTitle?: unknown;
      amountInr?: unknown;
    };
    const { campaignCode, campaignTitle, amountInr } = body;
    const parsedAmount = Number(amountInr);
    if (
      typeof campaignCode !== 'string' ||
      !campaignCode.trim() ||
      !Number.isInteger(parsedAmount) ||
      parsedAmount < 10 ||
      parsedAmount > 10000000
    ) {
      return {
        status: 400,
        body: { error: 'Valid campaignCode and integer amountInr (10 - 10,000,000) are required.' },
      };
    }

    const nonce = crypto.randomBytes(4).toString('hex').toUpperCase();
    const demoReferenceId = `SAHAYA-DEMO-${nonce}`;
    const note = `DEMO-${campaignCode.trim().slice(0, 20)}`;
    const upiUri = `upi://pay?pa=sahayaone.demo@okaxis&pn=SAHAYA%20ONE%20DEMO&am=${parsedAmount}&cu=INR&tr=${demoReferenceId}&tn=${encodeURIComponent(
      `${note} ${typeof campaignTitle === 'string' ? campaignTitle.slice(0, 24) : ''}`.trim()
    )}`;

    return {
      status: 200,
      body: {
        mode: 'DEMO_QR_ONLY',
        disclaimer: 'Demonstration QR only. No real money is processed.',
        demoReferenceId,
        amountInr: parsedAmount,
        upiUri,
        generatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      status: 500,
      body: {
        error: err instanceof Error ? err.message : 'Failed to generate Demo QR.',
      },
    };
  }
}

const MAX_BODY_BYTES = 1024 * 1024; // 1MB

async function readJsonBodyFromStream(req: IncomingMessage): Promise<unknown> {
  const existingBody = (req as IncomingMessage & { body?: unknown }).body;
  if (existingBody !== undefined) {
    if (typeof existingBody === 'string') {
      return existingBody.trim() ? JSON.parse(existingBody) : {};
    }
    return existingBody;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new SyntaxError('Invalid JSON request body.'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown, extraHeaders?: Record<string, string>) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(extraHeaders ?? {}),
  };
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}

export async function dispatchNodeApi(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  options: {
    allowedMethods: Array<'GET' | 'POST'>;
    handler: (body: unknown) => Promise<ApiResult>;
  }
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const allowHeader = [...options.allowedMethods, 'OPTIONS'].join(', ');

  if (method === 'OPTIONS') {
    res.writeHead(204, { Allow: allowHeader, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  if (!options.allowedMethods.includes(method as 'GET' | 'POST')) {
    sendJson(res, 405, { error: `Method ${method} not allowed.` }, { Allow: allowHeader });
    return;
  }

  try {
    const body = method === 'GET' ? {} : await readJsonBodyFromStream(req);
    const result = await options.handler(body);
    sendJson(res, result.status, result.body);
  } catch (err) {
    if (err instanceof SyntaxError) {
      sendJson(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    const status = message.includes('too large') ? 413 : 500;
    sendJson(res, status, { error: message });
  }
}
