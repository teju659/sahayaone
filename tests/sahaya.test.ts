import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { classifyGeminiError } from '../server/geminiClient.ts';
import { fetchDistrictWeather } from '../server/agents/weatherService.ts';
import { handleHealth, handlePipChat } from '../server/apiHandlers.ts';
import { buildPipSystemInstruction, extractCaseIdsFromText } from '../server/agents/pipAssistant.ts';
import healthHandler from '../api/health.ts';
import pipChatHandler from '../api/pip/chat.ts';
import { SUPPORTED_LANGUAGES } from '../src/types/sahaya.ts';
import { t } from '../src/lib/i18n.ts';
import { DIRTY_DOZEN_PAYLOADS } from '../firestore.rules.test.ts';

function invokeVercelHandler(
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  options: { method: string; body?: unknown }
): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const raw = options.body !== undefined ? JSON.stringify(options.body) : '';
    const req = Readable.from(raw ? [Buffer.from(raw)] : []) as IncomingMessage & { body?: unknown };
    req.method = options.method;
    req.headers = { 'content-type': 'application/json' };

    const chunks: Buffer[] = [];
    let status = 200;
    let headers: Record<string, string | string[] | undefined> = {};

    const res = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        cb();
      },
    }) as unknown as ServerResponse;

    res.writeHead = ((code: number, hdrs?: Record<string, string | string[]>) => {
      status = code;
      if (hdrs) headers = hdrs;
      return res;
    }) as ServerResponse['writeHead'];

    const origEnd = res.end.bind(res);
    res.end = ((chunk?: unknown) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      origEnd();
      const text = Buffer.concat(chunks).toString('utf8');
      resolve({
        status,
        headers,
        json: text ? (JSON.parse(text) as Record<string, unknown>) : {},
      });
      return res;
    }) as ServerResponse['end'];

    handler(req, res).catch(reject);
  });
}

test('classifyGeminiError handles HTTP 503 gracefully with temporary unavailability', () => {
  const err503 = classifyGeminiError(new Error('503 Service Unavailable: model overloaded'));
  assert.equal(err503.status, 503);
  assert.equal(err503.temporaryUnavailable, true);
  assert.match(err503.message, /temporarily unavailable/i);
});

test('classifyGeminiError handles 429, 403, and 404 distinctly without masking failures', () => {
  const err429 = classifyGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(err429.status, 429);
  assert.equal(err429.temporaryUnavailable, true);

  const err403 = classifyGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(err403.status, 502);
  assert.equal(err403.temporaryUnavailable, false);

  const err404 = classifyGeminiError({ status: 404, message: 'NOT_FOUND' });
  assert.equal(err404.status, 502);
});

test('All 12 Indian languages are registered and localize cleanly', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 12);
  const codes = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
  for (const required of ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'or', 'ur']) {
    assert.ok(codes.has(required as (typeof SUPPORTED_LANGUAGES)[number]['code']), `Missing language ${required}`);
    const bundle = t(required as (typeof SUPPORTED_LANGUAGES)[number]['code']);
    assert.ok(bundle.heroTitle.length > 5);
    assert.ok(bundle.demoPaymentBanner.toLowerCase().includes('demo'));
  }
});

test('Weather Guardian explicitly labels contingency advisory when coordinates are unknown', async () => {
  const weather = await fetchDistrictWeather({
    district: 'UnknownRemoteTaluk',
    state: 'TestState',
  });
  assert.equal(weather.riskLevel, 'UNKNOWN');
  assert.match(weather.sourceLabel, /Simulated Contingency Advisory/i);
  assert.match(weather.advisory, /coordinator must verify/i);
});

test('Security rules Dirty Dozen matrix covers all 12 adversarial payloads', () => {
  assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
  for (const item of DIRTY_DOZEN_PAYLOADS) {
    assert.equal(item.expected, 'PERMISSION_DENIED');
  }
});

test('Pip Case ID grounding distinguishes valid records from invalid/missing IDs', () => {
  const ids = extractCaseIdsFromText('Please check sah-2026-1041 and SAH-9999-MISSING.');
  assert.deepEqual(ids, ['SAH-2026-1041', 'SAH-9999-MISSING']);

  const validPrompt = buildPipSystemInstruction({
    message: 'Check SAH-2026-1041',
    language: 'en',
    history: [],
    contextSummary: {
      activeCasesCount: 1,
      verifiedAssistanceCenters: [{ name: 'Vijayawada Central Depot', city: 'Vijayawada', state: 'Andhra Pradesh' }],
      sampleCaseStatuses: [
        {
          caseCode: 'SAH-2026-1041',
          title: 'Potable drinking water for ward 14',
          status: 'DISPATCHED',
          nextPendingStep: 'Confirm recipient delivery',
          district: 'NTR',
          state: 'Andhra Pradesh',
        },
      ],
    },
  });
  assert.match(validPrompt, /Direct Case ID matches found for this message: SAH-2026-1041/);
  assert.match(validPrompt, /DISPATCHED/);

  const invalidPrompt = buildPipSystemInstruction({
    message: 'Status of SAH-9999-FAKE?',
    language: 'en',
    history: [],
    contextSummary: {
      activeCasesCount: 1,
      verifiedAssistanceCenters: [],
      sampleCaseStatuses: [
        {
          caseCode: 'SAH-2026-1041',
          title: 'Potable drinking water',
          status: 'DISPATCHED',
        },
      ],
    },
  });
  assert.match(invalidPrompt, /NOT FOUND in currently accessible SAHAYA ONE records: SAH-9999-FAKE/);
  assert.match(invalidPrompt, /NEVER guess or invent a status/);
});

test('Vercel API endpoints return expected HTTP status codes, validation errors, and 503 when API key is missing', async () => {
  const healthDirect = await handleHealth();
  assert.equal(healthDirect.status, 200);
  assert.equal(healthDirect.body.service, 'SAHAYA ONE');

  const healthVercel = await invokeVercelHandler(healthHandler, { method: 'GET' });
  assert.equal(healthVercel.status, 200);
  assert.equal(healthVercel.json.status, 'ok');

  const wrongMethod = await invokeVercelHandler(pipChatHandler, { method: 'GET' });
  assert.equal(wrongMethod.status, 405);
  assert.match(String(wrongMethod.json.error), /not allowed/i);

  const emptyMessage = await invokeVercelHandler(pipChatHandler, {
    method: 'POST',
    body: { message: '   ', language: 'en' },
  });
  assert.equal(emptyMessage.status, 400);

  const savedKey = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;
    const missingKey = await handlePipChat({ message: 'How can I track my Case ID?', language: 'en' });
    assert.equal(missingKey.status, 503);
    assert.equal(missingKey.body.temporaryUnavailable, true);
    assert.match(String(missingKey.body.error), /GEMINI_API_KEY/i);
  } finally {
    if (savedKey !== undefined) {
      process.env.GEMINI_API_KEY = savedKey;
    }
  }
});
