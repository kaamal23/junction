import type { BackendRegistry } from '$lib/core/registry';
import type { BackendConfig } from '$lib/core/types';

/**
 * Every adapter is a dynamic import so the base bundle never pays for backends
 * the user hasn't configured. Adding an adapter means one line here plus the
 * file, its test, and a row in docs/ADAPTERS.md.
 */
export function registerBuiltinAdapters(registry: BackendRegistry): void {
  registry.registerAdapter('openai-compatible', async (c: BackendConfig) => {
    const { OpenAICompatibleTextBackend } = await import('./text/openai-compatible');
    return new OpenAICompatibleTextBackend(c);
  });

  registry.registerAdapter('llamacpp', async (c: BackendConfig) => {
    const { LlamaCppTextBackend } = await import('./text/llamacpp');
    return new LlamaCppTextBackend(c);
  });

  registry.registerAdapter('ollama', async (c: BackendConfig) => {
    const { OllamaTextBackend } = await import('./text/ollama');
    return new OllamaTextBackend(c);
  });

  registry.registerAdapter('koboldcpp', async (c: BackendConfig) => {
    const { KoboldCppTextBackend } = await import('./text/koboldcpp');
    return new KoboldCppTextBackend(c);
  });

  registry.registerAdapter('anthropic', async (c: BackendConfig) => {
    const { AnthropicTextBackend } = await import('./text/anthropic');
    return new AnthropicTextBackend(c);
  });

  registry.registerAdapter('gemini', async (c: BackendConfig) => {
    const { GeminiTextBackend } = await import('./text/gemini');
    return new GeminiTextBackend(c);
  });

  registry.registerAdapter('comfyui', async (c: BackendConfig) => {
    const { ComfyUIImageBackend } = await import('./image/comfyui');
    return new ComfyUIImageBackend(c);
  });

  registry.registerAdapter('a1111', async (c: BackendConfig) => {
    const { A1111ImageBackend } = await import('./image/a1111');
    return new A1111ImageBackend(c);
  });
}
