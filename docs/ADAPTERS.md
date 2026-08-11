# Adapters

Every backend implements an interface from `src/lib/core/types.ts`. Unsupported methods throw `NotSupportedError`; they never fake a result.

## Text

| Adapter | Endpoints | Streaming | Notes |
|---|---|---|---|
| `OpenAICompatibleTextBackend` | `GET /v1/models`, `POST /v1/chat/completions`, `POST /v1/embeddings` | SSE | Base class for OpenAI, Grok, NVIDIA NIM, OpenRouter, LM Studio, llama.cpp server, koboldcpp's OpenAI surface |
| `LlamaCppTextBackend` | above + `POST /completion`, `POST /tokenize`, `POST /props` | SSE | Exposes real token counts and slot info |
| `OllamaTextBackend` | `GET /api/tags`, `POST /api/chat`, `POST /api/embed` | NDJSON | Different schema, not OpenAI-shaped by default |
| `KoboldCppTextBackend` | `POST /api/v1/generate`, `GET /api/extra/version`, `/api/extra/generate/stream` | SSE | Native API unlocks Memory, Author's Note, World Info, ContextShift |
| `AnthropicTextBackend` | `POST /v1/messages`, `GET /v1/models` | SSE | System prompt is a top-level field, not a message |
| `GeminiTextBackend` | `POST /v1beta/models/{model}:streamGenerateContent` | SSE | `contents`/`parts` shape, roles are `user`/`model` |

## Image

| Adapter | Endpoints | Progress | Notes |
|---|---|---|---|
| `ComfyUIImageBackend` | `POST /prompt`, `GET /history/{id}`, `GET /view`, `WS /ws` | WebSocket | Also implements `WorkflowBackend`: import/export raw graph JSON unmodified |
| `A1111ImageBackend` | `POST /sdapi/v1/txt2img`, `/img2img`, `GET /sdapi/v1/sd-models`, `/progress` | Poll | Works with Forge and Forge Neo unchanged |
| `InvokeAIImageBackend` | planned | | Phase 3 |

## Adding one

If the backend speaks `/v1/chat/completions`, do **not** write a new adapter. Register an `OpenAICompatibleTextBackend` with a different base URL and auth shim. That trick is why Cherry Studio and SillyTavern support so many providers cheaply, and it is the cheapest coverage available.
