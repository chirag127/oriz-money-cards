import { describe, expect, it, vi } from 'vitest';
import { createAiClient, PROVIDERS, type ProviderId } from '@chirag127/oz-ai';
import { aiFeature } from '../../src/lib/ai';

const only = (id: ProviderId) => Object.fromEntries(PROVIDERS.map((provider) => [provider.id, provider.id === id]));
const messages = [{ role: 'user' as const, content: 'Synthetic private financial input' }];
const floors = ['cards.pick', 'cards.rewards', 'cards.interest', 'cards.statement'] as const;

describe('Cards installed AI privacy boundary', () => {
  it.each(floors)('%s never dispatches personal input to enabled remote providers', async (feature) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const id of ['gemini', 'custom', 'pollinations', 'ollama'] as const) {
      const client = createAiClient({ storage: null, defaultRetries: 0, fetch, enabled: only(id),
        keys: { gemini: 'synthetic-key', custom: 'synthetic-key' }, customUrl: 'https://remote.example.invalid/v1',
        ollamaUrl: 'https://remote.example.invalid', models: { ollama: 'synthetic-model' } });
      await expect(client.chat({ messages, privacy: aiFeature(feature).floor }).text).rejects.toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['http://localhost:11434', 'http://127.0.0.1:11434', 'http://[::1]:11434'])('permits explicitly enabled loopback %s with redirects blocked', async (base) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.redirect).toBe('error');
      return Response.json({ choices: [{ message: { content: 'Local synthetic answer' } }] });
    });
    const client = createAiClient({ storage: null, defaultRetries: 0, fetch, enabled: only('ollama'),
      ollamaUrl: base, models: { ollama: 'synthetic-model' } });
    await expect(client.chat({ messages, stream: false, privacy: aiFeature('cards.statement').floor }).text).resolves.toBe('Local synthetic answer');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toBe(`${base}/v1/chat/completions`);
  });

  it.each(['http://localhost.example.invalid', 'http://localhost@remote.example.invalid', 'http://192.168.1.5:11434', 'http://127.1:11434', 'http://localhost:11434?next=https://remote.example.invalid'])('rejects deceptive or non-loopback destination %s before fetching', async (base) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const client = createAiClient({ storage: null, defaultRetries: 0, fetch, enabled: only('ollama'), ollamaUrl: base, models: { ollama: 'synthetic-model' } });
    await expect(client.chat({ messages, privacy: 'local' }).text).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not send the prompt after loopback discovery rejects a redirect', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (_input, init) => {
      expect(init?.redirect).toBe('error');
      throw new TypeError('Synthetic redirect rejected');
    });
    const client = createAiClient({ storage: null, defaultRetries: 0, fetch, enabled: only('ollama'), ollamaUrl: 'http://localhost:11434' });
    await expect(client.chat({ messages, privacy: 'local' }).text).rejects.toThrow();
    expect(fetch.mock.calls.length).toBeGreaterThan(0);
    for (const [input, init] of fetch.mock.calls) {
      expect(String(input)).not.toContain('/chat/completions');
      expect(init?.body).toBeUndefined();
    }
  });
});
