import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeExtraUsageConsent, issueExtraUsageConsent } from './chat';

beforeEach(() => {
  vi.stubEnv('OPENAI_API_KEY', 'test-openai-key-for-consent-signing');
  vi.stubEnv('CHAT_CONSENT_SECRET', '');
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('VERCEL_ENV', '');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.stubEnv('REDIS_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Dalil paid-usage consent tokens', () => {
  it('issues a signed token bound to the originating IP and consumes it once', async () => {
    const token = await issueExtraUsageConsent('192.0.2.10');
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

    expect(await consumeExtraUsageConsent(token!, '192.0.2.10')).toBe(true);
    expect(await consumeExtraUsageConsent(token!, '192.0.2.10')).toBe(false);
  });

  it('rejects a token presented from a different IP without consuming it', async () => {
    const token = await issueExtraUsageConsent('192.0.2.11');
    expect(await consumeExtraUsageConsent(token!, '192.0.2.12')).toBe(false);
    expect(await consumeExtraUsageConsent(token!, '192.0.2.11')).toBe(true);
  });

  it('rejects a modified token', async () => {
    const token = await issueExtraUsageConsent('192.0.2.13');
    const modified = token!.slice(0, -1) + (token!.endsWith('a') ? 'b' : 'a');
    expect(await consumeExtraUsageConsent(modified, '192.0.2.13')).toBe(false);
  });
});
