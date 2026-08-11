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

/**
 * The workhorse.
 *
 * OpenAI, xAI Grok, NVIDIA NIM, OpenRouter-style aggregators, LM Studio,
 * llama.cpp server and koboldcpp's OpenAI surface all speak this schema. One
 * good implementation plus a per-provider auth shim is the cheapest possible
 * provider coverage, which is exactly how the incumbents get their long
 * connector lists. Do not fork this class for a provider that only differs by
 * base URL or header.
 */
export class OpenAICompatibleTextBackend implements TextBackend {
  readonly id: string;
  readonly kind: string;
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    chat: true,
    streaming: true,
    embeddings: true,
    vision: true,
    tools: true
  };

  constructor(protected config: BackendConfig) {
    this.id = config.id;
    this.kind = config.kind || 'openai-compatible';
  }

  protected headers(): Record<string, string> {
    return {
      ...(this.config.apiKey ? { authorization: `Bearer ${this.config.apiKey}` } : {}),
      ...this.config.headers
    };
  }

  protected url(path: string): string {
    return joinUrl(this.config.baseUrl, path);
  }

  protected get timeoutMs(): number {
    return this.config.timeoutMs ?? 120_000;
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await request(this.url('/v1/models'), {
        headers: this.headers(),
        timeoutMs: 5000,
        signal,
        backendId: this.id
      });
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const data = await getJson<{ data?: Array<{ id: string; context_length?: number }> }>(
      this.url('/v1/models'),
      { headers: this.headers(), signal, backendId: this.id, timeoutMs: 15_000 }
    );
    return (data.data ?? []).map((m) => ({ id: m.id, contextLength: m.context_length }));
  }

  /** Flatten Junction's content parts into OpenAI's message shape. */
  protected toWireMessages(messages: Message[]): unknown[] {
    return messages.map((m) => {
      const textOnly = m.content.every((p) => p.type === 'text');
      if (textOnly) {
        return {
          role: m.role,
          content: m.content.map((p) => (p.type === 'text' ? p.text : '')).join('')
        };
      }
      return {
        role: m.role,
        content: m.content.map((p) =>
          p.type === 'text'
            ? { type: 'text', text: p.text }
            : { type: 'image_url', image_url: { url: p.uri } }
        )
      };
    });
  }

  protected chatBody(req: ChatRequest, stream: boolean): Record<string, unknown> {
    const p = req.params ?? {};
    return {
      model: p.model ?? this.config.defaultModel,
      messages: this.toWireMessages(req.messages),
      stream,
      ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
      ...(p.topP !== undefined ? { top_p: p.topP } : {}),
      ...(p.maxTokens !== undefined ? { max_tokens: p.maxTokens } : {}),
      ...(p.stop ? { stop: p.stop } : {}),
      ...(p.seed !== undefined ? { seed: p.seed } : {}),
      ...p.extra
    };
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const res = await request(this.url('/v1/chat/completions'), {
      method: 'POST',
      headers: this.headers(),
      body: this.chatBody(req, true),
      signal: req.signal,
      timeoutMs: this.timeoutMs,
      backendId: this.id
    });

    for await (const payload of sseLines(res)) {
      if (payload === '[DONE]') break;
      let chunk: {
        choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue; // keep-alive or partial frame
      }

      const choice = chunk.choices?.[0];
      const text = choice?.delta?.content;
      if (text) yield { type: 'delta', text };
      if (chunk.usage) {
        yield {
          type: 'usage',
          promptTokens: chunk.usage.prompt_tokens,
          completionTokens: chunk.usage.completion_tokens
        };
      }
      if (choice?.finish_reason) yield { type: 'done', finishReason: choice.finish_reason };
    }

    yield { type: 'done' };
  }

  async tokenize(_text: string): Promise<number[]> {
    throw new NotSupportedError('tokenize', this.id);
  }

  async embed(input: string[], signal?: AbortSignal): Promise<number[][]> {
    const data = await postJson<{ data: Array<{ embedding: number[] }> }>(
      this.url('/v1/embeddings'),
      { model: this.config.defaultModel, input },
      { headers: this.headers(), signal, backendId: this.id, timeoutMs: this.timeoutMs }
    );
    return data.data.map((d) => d.embedding);
  }
}

/**
 * Providers that are just "OpenAI-compatible with a different base URL".
 * Adding one is a config entry, not a file.
 */
export const OPENAI_COMPATIBLE_PRESETS: Record<string, { label: string; baseUrl: string }> = {
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com' },
  grok: { label: 'xAI Grok', baseUrl: 'https://api.x.ai' },
  nim: { label: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api' },
  metallama: { label: 'Meta Llama API', baseUrl: 'https://api.llama.com/compat' },
  lmstudio: { label: 'LM Studio', baseUrl: 'http://localhost:1234' }
};
