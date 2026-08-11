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

/** Google Gemini. `contents`/`parts`, and the assistant role is called `model`. */
export class GeminiTextBackend implements TextBackend {
  readonly id: string;
  readonly kind = 'gemini';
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
    return joinUrl(this.config.baseUrl || 'https://generativelanguage.googleapis.com', path);
  }

  private headers(): Record<string, string> {
    return { 'x-goog-api-key': this.config.apiKey ?? '', ...this.config.headers };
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
    const out = await getJson<{
      models: Array<{ name: string; displayName?: string; inputTokenLimit?: number }>;
    }>(this.url('/v1beta/models'), {
      headers: this.headers(),
      signal,
      backendId: this.id,
      timeoutMs: 15_000
    });
    return out.models.map((m) => ({
      id: m.name.replace(/^models\//, ''),
      label: m.displayName,
      contextLength: m.inputTokenLimit
    }));
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const p = req.params ?? {};
    const model = p.model ?? this.config.defaultModel ?? 'gemini-2.0-flash';

    const systemText = req.messages
      .filter((m) => m.role === 'system')
      .flatMap((m) => m.content)
      .map((c) => (c.type === 'text' ? c.text : ''))
      .join('\n')
      .trim();

    const contents = req.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: m.content.map((c) =>
          c.type === 'text'
            ? { text: c.text }
            : { inlineData: { mimeType: c.mime, data: stripDataUrl(c.uri) } }
        )
      }));

    const res = await request(
      this.url(`/v1beta/models/${model}:streamGenerateContent?alt=sse`),
      {
        method: 'POST',
        headers: this.headers(),
        signal: req.signal,
        backendId: this.id,
        timeoutMs: this.config.timeoutMs ?? 120_000,
        body: {
          contents,
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          generationConfig: {
            ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
            ...(p.topP !== undefined ? { topP: p.topP } : {}),
            ...(p.topK !== undefined ? { topK: p.topK } : {}),
            ...(p.maxTokens !== undefined ? { maxOutputTokens: p.maxTokens } : {}),
            ...(p.stop ? { stopSequences: p.stop } : {})
          },
          ...p.extra
        }
      }
    );

    for await (const payload of sseLines(res)) {
      try {
        const chunk = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
          usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };
        const cand = chunk.candidates?.[0];
        for (const part of cand?.content?.parts ?? []) {
          if (part.text) yield { type: 'delta', text: part.text };
        }
        if (chunk.usageMetadata) {
          yield {
            type: 'usage',
            promptTokens: chunk.usageMetadata.promptTokenCount,
            completionTokens: chunk.usageMetadata.candidatesTokenCount
          };
        }
        if (cand?.finishReason) yield { type: 'done', finishReason: cand.finishReason };
      } catch {
        continue;
      }
    }
    yield { type: 'done' };
  }

  async tokenize(): Promise<number[]> {
    throw new NotSupportedError('tokenize', this.id);
  }

  async embed(input: string[], signal?: AbortSignal): Promise<number[][]> {
    const model = this.config.defaultModel ?? 'text-embedding-004';
    const out = await getJson<{ embeddings: Array<{ values: number[] }> }>(
      this.url(`/v1beta/models/${model}:batchEmbedContents`),
      {
        method: 'POST',
        headers: this.headers(),
        signal,
        backendId: this.id,
        body: {
          requests: input.map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] }
          }))
        }
      }
    );
    return out.embeddings.map((e) => e.values);
  }
}

function stripDataUrl(uri: string): string {
  const comma = uri.indexOf(',');
  return uri.startsWith('data:') && comma !== -1 ? uri.slice(comma + 1) : uri;
}
