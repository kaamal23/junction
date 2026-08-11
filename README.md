# Junction

> A unified, lightweight, extensible AI front-end. One thin client for text, image, and video generation across local engines and cloud providers.

Junction is **not** an inference engine. It is an excellent, thin orchestrator over engines that already exist (llama.cpp, Ollama, koboldcpp, ComfyUI, A1111/Forge, InvokeAI) and cloud APIs (OpenAI, Anthropic, Gemini, Grok, Meta Llama API, NVIDIA NIM, OpenRouter-style aggregators).

## Why

| Existing tool | Gap Junction fills |
|---|---|
| Open WebUI | Feature-rich but server-shaped (Docker + Python), 0.5-1GB+ idle RAM on constrained hardware |
| SillyTavern | Deep, but roleplay-first and power-user framed; mobile was an afterthought |
| Cherry Studio | Great multi-provider client, but Electron and desktop-only |
| ComfyUI / A1111 / Forge / InvokeAI | Excellent image engines, but none is a general text+image+video chat client |

Nobody has shipped "one app, many providers, AND lightweight, AND mobile-capable." That is the lane.

## Design principles

1. **Thin client, fat backends.** The app never runs inference.
2. **One inbox for text, image, and video.** A single thread can mix an LLM turn with an inline ComfyUI render.
3. **Backend-agnostic by construction.** Every capability is an interface; backends are adapters.
4. **Local-first data.** SQLite/IndexedDB, no mandatory account, optional user-owned sync.
5. **Plugins extend, they don't bloat.** Base install stays small; plugins are sandboxed and removable.
6. **Progressive disclosure.** Simple chat by default; raw ComfyUI graphs one tap away.
7. **No dark patterns, no forced telemetry.**

## Stack

- **Shell:** Tauri 2.x (OS WebView, ~2.5-10MB bundle, ~30-40MB idle RAM) targeting Windows/macOS/Linux/iOS/Android
- **UI:** Svelte 5 + Vite (small runtime, fast on low-end devices)
- **Also ships as:** a PWA build for zero-install browser use
- **Storage:** SQLite via `tauri-plugin-sql` on native, IndexedDB in the PWA. Media on disk, references in the DB.

## Quick start

```bash
pnpm install
pnpm dev            # web / PWA dev server
pnpm tauri dev      # native shell (requires Rust toolchain)
pnpm test           # vitest
pnpm build          # PWA production build
```

Point Junction at a backend from **Settings -> Backends**, or hit **Scan LAN** to probe the usual suspects (Ollama :11434, koboldcpp :5001, llama.cpp :8080, ComfyUI :8188, A1111/Forge :7860).

## Repo layout

```
src/lib/core        capability interfaces, registry, router, streaming, discovery
src/lib/adapters    one file per backend, text/ and image/
src/lib/plugins     manifest schema + sandboxed worker runtime
src/lib/store       local-first persistence
src/lib/ui          Svelte components
src-tauri           Rust shell (thin: window, fs, sql, http passthrough)
plugins/            first-party example plugins
docs/               architecture, adapters, plugins, roadmap, open decisions
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [AGENTS.md](AGENTS.md).

## Status

Phase 0 scaffold. See [docs/ROADMAP.md](docs/ROADMAP.md).

## License

Apache-2.0
