import type {
  BackendCapabilities,
  BackendConfig,
  ChatRequest,
  ModelInfo,
  StreamEvent,
  TextBackend
} from '$lib/core/types';
import { NO_CAPABILITIES } from '$lib/core/types';
import { getJson, joinUrl, postJson, request } from '$lib/core/http';
import { ndjson } from '$lib/core/stream';
import { NotSupportedError } from '$lib/core/errors';

interface OllamaChatChunk {
  message?: { content?: string; images?: string[] };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

/**
 * Ollama speaks NDJSON on /api/chat rather than SSE, and its options live in a
 * nested `options` object. It does expose an OpenAI-compatible surface, but the
 * native one reports eval counts we want for the context meter.
 */
export class OllamaTextBackend implements TextBackend {
  readonly id: string;
  readonly kind = 'ollama';
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    chat: true,
    streaming: true,
    embeddings: true,
    vision: true
  };

  constructor(private config: BackendConfig) {
    this.id = config.id;
  }

  private url(path: string): string {
    return joinUrl(this.config.baseUrl, path);
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await request(this.url('/api/tags'), { timeoutMs: 4000, signal, backendId: this.id });
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const data = await getJson<{ models: Array<{ name: string; details?: unknown }> }>(
      this.url('/api/tags'),
      { signal, backendId: this.id, timeoutMs: 15_000 }
    );
    return data.models.map((m) => ({ id: m.name, meta: { details: m.details } }));
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const p = req.params ?? {};
    const res = await request(this.url('/api/chat'), {
      method: 'POST',
      backendId: this.id,
      signal: req.signal,
      timeoutMs: this.config.timeoutMs ?? 120_000,
      body: {
        model: p.model ?? this.config.defaultModel,
        stream: true,
        messages: req.messages.map((m) => ({
          role: m.role,
          content: m.content
            .filter((c) => c.type === 'text')
            .map((c) => (c.type === 'text' ? c.text : ''))
            .join(''),
          images: m.content
            .filter((c) => c.type === 'image')
            .map((c) => (c.type === 'image' ? stripDataUrl(c.uri) : ''))
        })),
        options: {
          ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
          ...(p.topP !== undefined ? { top_p: p.topP } : {}),
          ...(p.topK !== undefined ? { top_k: p.topK } : {}),
          ...(p.maxTokens !== undefined ? { num_predict: p.maxTokens } : {}),
          ...(p.seed !== undefined ? { seed: p.seed } : {}),
          ...(p.stop ? { stop: p.stop } : {}),
          ...p.extra
        }
      }
    });

    for await (const chunk of ndjson<OllamaChatChunk>(res)) {
      const text = chunk.message?.content;
      if (text) yield { type: 'delta', text };
      if (chunk.done) {
        yield {
          type: 'usage',
          promptTokens: chunk.prompt_eval_count,
          completionTokens: chunk.eval_count
        };
        yield { type: 'done', finishReason: chunk.done_reason };
        return;
      }
    }
    yield { type: 'done' };
  }

  async tokenize(): Promise<number[]> {
    throw new NotSupportedError('tokenize', this.id);
  }

  async embed(input: string[], signal?: AbortSignal): Promise<number[][]> {
    const out = await postJson<{ embeddings: number[][] }>(
      this.url('/api/embed'),
      { model: this.config.defaultModel, input },
      { signal, backendId: this.id }
    );
    return out.embeddings;
  }
}

function stripDataUrl(uri: string): string {
  const comma = uri.indexOf(',');
  return uri.startsWith('data:') && comma !== -1 ? uri.slice(comma + 1) : uri;
}
