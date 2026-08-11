import type {
  BackendCapabilities,
  BackendConfig,
  ChatRequest,
  Message,
  ModelInfo,
  StreamEvent,
  TextBackend
} from '$lib/core/types';
import { NO_CAPABILITIES } from '$lib/core/types';
import { getJson, joinUrl, postJson, request } from '$lib/core/http';
import { sseLines } from '$lib/core/stream';
import { NotSupportedError } from '$lib/core/errors';

export interface KoboldContext {
  /** Persistent character/world facts, always kept in context. */
  memory?: string;
  /** Injected a few lines from the end of the prompt. */
  authorsNote?: string;
  /** Keyword-triggered lore entries. */
  worldInfo?: Array<{ keys: string[]; content: string }>;
}

/**
 * koboldcpp's native API.
 *
 * Worth the extra adapter (rather than using its OpenAI surface) because it
 * exposes Memory, Author's Note, World Info and ContextShift: exactly the
 * primitives a long-context / character UI needs, and the reason koboldcpp
 * avoids reprocessing the whole prompt every turn.
 */
export class KoboldCppTextBackend implements TextBackend {
  readonly id: string;
  readonly kind = 'koboldcpp';
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    chat: true,
    streaming: true,
    tokenize: true
  };

  context: KoboldContext = {};

  constructor(private config: BackendConfig) {
    this.id = config.id;
  }

  private url(path: string): string {
    return joinUrl(this.config.baseUrl, path);
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await request(this.url('/api/extra/version'), { timeoutMs: 4000, signal, backendId: this.id });
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const out = await getJson<{ result: string }>(this.url('/api/v1/model'), {
      signal,
      backendId: this.id,
      timeoutMs: 10_000
    });
    return [{ id: out.result, label: out.result }];
  }

  /** Kobold is completion-shaped, so roles become a transcript. */
  private renderPrompt(messages: Message[]): string {
    const lines = messages.map((m) => {
      const text = m.content
        .filter((c) => c.type === 'text')
        .map((c) => (c.type === 'text' ? c.text : ''))
        .join('');
      if (m.role === 'system') return text;
      return `${m.role === 'user' ? 'User' : 'Assistant'}: ${text}`;
    });
    return `${lines.join('\n')}\nAssistant:`;
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const p = req.params ?? {};
    const res = await request(this.url('/api/extra/generate/stream'), {
      method: 'POST',
      backendId: this.id,
      signal: req.signal,
      timeoutMs: this.config.timeoutMs ?? 120_000,
      body: {
        prompt: this.renderPrompt(req.messages),
        max_length: p.maxTokens ?? 512,
        temperature: p.temperature ?? 0.7,
        top_p: p.topP ?? 0.9,
        top_k: p.topK ?? 0,
        stop_sequence: p.stop ?? ['User:'],
        ...(p.seed !== undefined ? { sampler_seed: p.seed } : {}),
        ...(this.context.memory ? { memory: this.context.memory } : {}),
        ...(this.context.authorsNote ? { authors_note: this.context.authorsNote } : {}),
        ...(this.context.worldInfo?.length
          ? { world_info: this.context.worldInfo.map((w) => ({ keys: w.keys, content: w.content })) }
          : {}),
        ...p.extra
      }
    });

    for await (const payload of sseLines(res)) {
      try {
        const chunk = JSON.parse(payload) as { token?: string; finish_reason?: string };
        if (chunk.token) yield { type: 'delta', text: chunk.token };
        if (chunk.finish_reason) yield { type: 'done', finishReason: chunk.finish_reason };
      } catch {
        continue;
      }
    }
    yield { type: 'done' };
  }

  async tokenize(text: string, signal?: AbortSignal): Promise<number[]> {
    const out = await postJson<{ ids: number[] }>(
      this.url('/api/extra/tokencount'),
      { prompt: text },
      { signal, backendId: this.id }
    );
    return out.ids ?? [];
  }

  async embed(): Promise<number[][]> {
    throw new NotSupportedError('embeddings', this.id);
  }
}
