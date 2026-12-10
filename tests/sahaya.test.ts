import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGeminiError } from '../server/geminiClient.ts';
import { fetchDistrictWeather } from '../server/agents/weatherService.ts';
import { SUPPORTED_LANGUAGES } from '../src/types/sahaya.ts';
import { t } from '../src/lib/i18n.ts';
import { DIRTY_DOZEN_PAYLOADS } from '../firestore.rules.test.ts';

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
