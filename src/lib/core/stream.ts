import type { StreamEvent } from './types';

/** Parse a `text/event-stream` body into raw `data:` payload strings. */
export async function* sseLines(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('data:')) yield line.slice(5).trim();
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** Parse newline-delimited JSON (Ollama's streaming shape). */
export async function* ndjson<T>(res: Response): AsyncGenerator<T> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (line) yield JSON.parse(line) as T;
      }
    }
    if (buffer.trim()) yield JSON.parse(buffer) as T;
  } finally {
    reader.releaseLock();
  }
}

/**
 * Batch `delta` events into ~frameMs windows.
 *
 * This is the single most important perf primitive in the app. Rendering per
 * token is what makes other clients chew CPU on a phone; we repaint on frames.
 * Non-delta events (progress, usage, error, done) pass through immediately
 * after flushing whatever text is pending, so ordering is preserved.
 */
export async function* coalesce(
  source: AsyncIterable<StreamEvent>,
  frameMs = 50
): AsyncGenerator<StreamEvent> {
  let pending = '';
  let lastFlush = Date.now();

  for await (const ev of source) {
    if (ev.type === 'delta') {
      pending += ev.text;
      if (Date.now() - lastFlush >= frameMs) {
        yield { type: 'delta', text: pending };
        pending = '';
        lastFlush = Date.now();
      }
      continue;
    }
    if (pending) {
      yield { type: 'delta', text: pending };
      pending = '';
      lastFlush = Date.now();
    }
    yield ev;
  }

  if (pending) yield { type: 'delta', text: pending };
}

/** Collect a stream into a single string. Handy in tests and for non-streaming UI. */
export async function collectText(source: AsyncIterable<StreamEvent>): Promise<string> {
  let out = '';
  for await (const ev of source) {
    if (ev.type === 'delta') out += ev.text;
    if (ev.type === 'error') throw ev.error;
  }
  return out;
}
