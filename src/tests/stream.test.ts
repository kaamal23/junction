import { describe, expect, it } from 'vitest';
import { coalesce, collectText } from '../lib/core/stream';
import type { StreamEvent } from '../lib/core/types';

async function* tokens(...parts: string[]): AsyncGenerator<StreamEvent> {
  for (const text of parts) yield { type: 'delta', text };
  yield { type: 'done' };
}

describe('coalesce', () => {
  it('batches deltas without losing any text', async () => {
    expect(await collectText(coalesce(tokens('a', 'b', 'c', 'd'), 1000))).toBe('abcd');
  });

  it('emits far fewer events than tokens', async () => {
    const many = Array.from({ length: 500 }, (_, i) => String(i % 10));
    const events: StreamEvent[] = [];
    for await (const ev of coalesce(tokens(...many), 1000)) events.push(ev);
    // 500 tokens in, a handful of frames out. That is the whole perf promise.
    expect(events.filter((e) => e.type === 'delta').length).toBeLessThan(5);
  });

  it('flushes pending text before a non-delta event, preserving order', async () => {
    async function* mixed(): AsyncGenerator<StreamEvent> {
      yield { type: 'delta', text: 'partial' };
      yield { type: 'progress', value: 0.5 };
      yield { type: 'delta', text: '!' };
      yield { type: 'done' };
    }
    const types: string[] = [];
    for await (const ev of coalesce(mixed(), 1000)) types.push(ev.type);
    expect(types).toEqual(['delta', 'progress', 'delta', 'done']);
  });
});
