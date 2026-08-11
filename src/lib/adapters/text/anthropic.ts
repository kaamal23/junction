import type {
  BackendCapabilities,
  BackendConfig,
  ChatRequest,
  ModelInfo,
  StreamEvent,
  TextBackend
} from '$lib/core/types';
import { NO_CAPABILITIES } from '$lib/core/types';
import { getJson, joinUrl, request } from '$lib/core/http';
import { sseLines } from '$lib/core/stream';
import { NotSupportedError } from '$lib/core/errors';

/**
 * Anthropic Messages API. Genuinely different enough from OpenAI's schema to
 * warrant its own adapter: the system prompt is a top-level field, not a
 * message, and streaming uses typed events instead of choice deltas.
 */
export class AnthropicTextBackend implements TextBackend {
  readonly id: string;
  readonly kind = 'anthropic';
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    chat: true,
    streaming: true,
    vision: true,
    tools: true
  };

  constructor(private config: BackendConfig) {
    this.id = config.id;
  }

  private url(path: string): string {
    return joinUrl(this.config.baseUrl || 'https://api.anthropic.com', path);
  }

  private headers(): Record<string, string> {
    return {
      'x-api-key': this.config.apiKey ?? '',
      'anthropic-version': '2023-06-01',
      ...this.config.headers
    };
  }

  async health(): Promise<boolean> {
    try {
      await this.listModels();
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const out = await getJson<{ data: Array<{ id: string; display_name?: string }> }>(
      this.url('/v1/models'),
      { headers: this.headers(), signal, backendId: this.id, timeoutMs: 15_000 }
    );
    return out.data.map((m) => ({ id: m.id, label: m.display_name }));
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const p = req.params ?? {};
    const system = req.messages
      .filter((m) => m.role === 'system')
      .flatMap((m) => m.content)
      .map((c) => (c.type === 'text' ? c.text : ''))
      .join('\n')
      .trim();

    const messages = req.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role,
        content: m.content.map((c) =>
          c.type === 'text'
            ? { type: 'text', text: c.text }
            : {
                type: 'image',
                source: { type: 'base64', media_type: c.mime, data: stripDataUrl(c.uri) }
              }
        )
      }));

    const res = await request(this.url('/v1/messages'), {
      method: 'POST',
      headers: this.headers(),
      signal: req.signal,
      backendId: this.id,
      timeoutMs: this.config.timeoutMs ?? 120_000,
      body: {
        model: p.model ?? this.config.defaultModel,
        max_tokens: p.maxTokens ?? 4096,
        stream: true,
        ...(system ? { system } : {}),
        messages,
        ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
        ...(p.topP !== undefined ? { top_p: p.topP } : {}),
        ...(p.stop ? { stop_sequences: p.stop } : {}),
        ...p.extra
      }
    });

    for await (const payload of sseLines(res)) {
      let ev: {
        type?: string;
        delta?: { text?: string; stop_reason?: string };
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      try {
        ev = JSON.parse(payload);
      } catch {
        continue;
      }

      if (ev.type === 'content_block_delta' && ev.delta?.text) {
        yield { type: 'delta', text: ev.delta.text };
      } else if (ev.type === 'message_delta') {
        if (ev.usage) yield { type: 'usage', completionTokens: ev.usage.output_tokens };
        if (ev.delta?.stop_reason) yield { type: 'done', finishReason: ev.delta.stop_reason };
      } else if (ev.type === 'message_stop') {
        yield { type: 'done' };
        return;
      }
    }
    yield { type: 'done' };
  }

  async tokenize(): Promise<number[]> {
    throw new NotSupportedError('tokenize', this.id);
  }

  async embed(): Promise<number[][]> {
    throw new NotSupportedError('embeddings', this.id);
  }
}

function stripDataUrl(uri: string): string {
  const comma = uri.indexOf(',');
  return uri.startsWith('data:') && comma !== -1 ? uri.slice(comma + 1) : uri;
}
