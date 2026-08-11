import { beforeEach, describe, expect, it } from 'vitest';
import { OpenAICompatibleTextBackend } from '../lib/adapters/text/openai-compatible';
import { setTransport } from '../lib/core/http';
import { collectText } from '../lib/core/stream';
import type { BackendConfig, Message } from '../lib/core/types';

function sseResponse(chunks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const c of chunks) controller.enqueue(enc.encode(`data: ${c}\n\n`));
      controller.enqueue(enc.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const messages: Message[] = [
  { id: '1', role: 'user', content: [{ type: 'text', text: 'hi' }], createdAt: 0 }
];

function cfg(extra: Partial<BackendConfig> = {}): BackendConfig {
  return {
    id: 'test',
    label: 'test',
    kind: 'openai-compatible',
    baseUrl: 'http://localhost:8080',
    enabled: true,
    ...extra
  };
}

let lastRequest: { url: string; init: RequestInit } | null = null;

beforeEach(() => {
  lastRequest = null;
});

describe('OpenAICompatibleTextBackend', () => {
  it('posts the right shape and reassembles the stream', async () => {
    setTransport(async (url, init) => {
      lastRequest = { url: String(url), init: init! };
      return sseResponse([
        JSON.stringify({ choices: [{ delta: { content: 'Hel' } }] }),
        JSON.stringify({ choices: [{ delta: { content: 'lo' } }] }),
        JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })
      ]);
    });

    const backend = new OpenAICompatibleTextBackend(
      cfg({ apiKey: 'sk-test', defaultModel: 'some-model' })
    );

    expect(await collectText(backend.chat({ messages }))).toBe('Hello');
    expect(lastRequest!.url).toBe('http://localhost:8080/v1/chat/completions');

    const headers = lastRequest!.init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer sk-test');

    const body = JSON.parse(String(lastRequest!.init.body));
    expect(body.stream).toBe(true);
    expect(body.model).toBe('some-model');
    expect(body.messages).toEqual([{ role: 'user', content: 'hi' }]);
  });

  it('maps 401 to an auth error, not a generic failure', async () => {
    setTransport(async () => new Response('nope', { status: 401 }));
    const backend = new OpenAICompatibleTextBackend(cfg());
    await expect(collectText(backend.chat({ messages }))).rejects.toThrow(/Authentication failed/);
  });

  it('survives keep-alive frames and malformed JSON', async () => {
    setTransport(async () =>
      sseResponse(['', 'not json', JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })])
    );
    const backend = new OpenAICompatibleTextBackend(cfg());
    expect(await collectText(backend.chat({ messages }))).toBe('ok');
  });
});
