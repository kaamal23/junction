# Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ Client Shell (Tauri 2.x)  |  also buildable as PWA          │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │ Chat/Canvas  │  │ Model &      │  │ Plugin Runtime    │  │
│  │ UI (Svelte)  │  │ Backend Mgr  │  │ (sandboxed JS,    │  │
│  │              │  │ UI           │  │ manifest-driven)  │  │
│  └──────┬───────┘  └──────┬───────┘  └─────────┬─────────┘  │
│         └─────────────────┴────────────────────┘            │
│                    ┌──────▼───────────┐                     │
│                    │ Adapter Layer /  │  normalized schema  │
│                    │ Capability Router│  chat/image/video   │
│                    └──┬────┬────┬─────┘                     │
│         ┌─────────────┘    │    └──────────────┐            │
│         ▼                  ▼                   ▼            │
│  llama.cpp/Ollama/   ComfyUI/A1111/     OpenAI-compat/      │
│  koboldcpp adapters  Forge/InvokeAI     Anthropic/Gemini/   │
│  (HTTP + WS)         adapters           Grok/NIM adapters   │
└─────────────────────────────────────────────────────────────┘
         │                                    │
  Local/LAN backends                  Cloud provider APIs
```

## Layers

**Core (`src/lib/core`)** owns the vocabulary: `TextBackend`, `ImageBackend`, `WorkflowBackend`, normalized `Message`, `GenerationParams`, `StreamEvent`. It has zero knowledge of any specific provider and zero DOM dependencies, so it is unit-testable in Node.

**Registry + Router.** The registry holds configured backend instances (endpoint URL, optional key, declared capabilities). The router resolves "which backend serves this request" from an explicit selection or a per-capability default, then delegates. UI never imports an adapter.

**Adapters (`src/lib/adapters`)** are lazily imported. `OpenAICompatibleTextBackend` is the workhorse: OpenAI, Grok, NVIDIA NIM, OpenRouter-style aggregators, llama.cpp server, koboldcpp's OpenAI surface, and LM Studio are all thin subclasses or plain configs of it. Only Anthropic and Gemini need genuinely different request shaping.

**Streaming.** SSE for OpenAI-shaped and Anthropic, NDJSON for Ollama, WebSocket for ComfyUI progress. All of it is normalized into an `AsyncIterable<StreamEvent>` and then run through `coalesce()` before it reaches Svelte, so the UI repaints on ~50ms frames instead of per token. Open WebUI's own performance docs exist because it does the naive thing here.

**Storage.** SQLite through `tauri-plugin-sql` on native, IndexedDB in the PWA, behind one `Store` interface. Generated media is written to the app data dir and referenced by path. Chat autosave is debounced and batched, never per token.

**Plugins.** A Web Worker per plugin, no ambient `fetch`/`localStorage`, a structured-clone RPC bridge, permissions declared in `manifest.json` and enforced host-side. A plugin can register: a backend adapter, a slash command, a message renderer, a settings panel, or an image workflow preset.

## Why Tauri

OS WebView instead of a bundled Chromium: ~2.5-10MB bundles and ~30-40MB idle RAM versus Electron's 80-150MB / 200-300MB. Tauri 2 is the only option in the comparison set covering Windows, macOS, Linux, iOS, and Android from one codebase while keeping the frontend in ordinary web tech, which the plugin marketplace depends on.

The risk is that Tauri's mobile toolchain is the newest part of the stack. Mitigation: the PWA build is a first-class target from day one and shares 100% of the UI, adapter, and plugin code, so the native shell is replaceable without rewriting the app.

## What lives in Rust

As little as possible: window management, the SQL plugin, OS keychain access for API keys, filesystem writes for generated media, and an HTTP passthrough so LAN requests aren't blocked by browser CORS. No business logic.
