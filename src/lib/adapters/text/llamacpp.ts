import type { BackendConfig, ModelInfo } from '$lib/core/types';
import { getJson, postJson } from '$lib/core/http';
import { OpenAICompatibleTextBackend } from './openai-compatible';

/**
 * llama.cpp server. OpenAI-compatible for chat, plus native endpoints worth
 * having: real tokenization and the loaded model's actual context size, which
 * lets the UI show an honest context meter instead of guessing.
 */
export class LlamaCppTextBackend extends OpenAICompatibleTextBackend {
  constructor(config: BackendConfig) {
    super({ ...config, kind: 'llamacpp' });
    this.capabilities = { ...this.capabilities, tokenize: true };
  }

  override async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    try {
      return await super.listModels(signal);
    } catch {
      const props = await getJson<{
        model_path?: string;
        default_generation_settings?: { n_ctx?: number };
      }>(this.url('/props'), { headers: this.headers(), signal, backendId: this.id });
      const name = props.model_path?.split(/[\\/]/).pop() ?? 'loaded-model';
      return [{ id: name, contextLength: props.default_generation_settings?.n_ctx }];
    }
  }

  override async tokenize(text: string, signal?: AbortSignal): Promise<number[]> {
    const out = await postJson<{ tokens: number[] }>(
      this.url('/tokenize'),
      { content: text },
      { headers: this.headers(), signal, backendId: this.id }
    );
    return out.tokens;
  }
}
