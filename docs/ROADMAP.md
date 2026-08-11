# Roadmap

## Phase 0 - Prove the risky part (this scaffold)

A throwaway-grade prototype validating Tauri 2 mobile before committing: one chat screen, one backend adapter, real streaming, on a real Android and iOS device. If Tauri mobile can't carry it, the PWA build is the fallback and the shell decision reopens. **Everything else is blocked behind this answer.**

## Phase 1 - Usable text client

Core interfaces, registry, router. Adapters: OpenAI-compatible generic, Ollama, llama.cpp server, koboldcpp. Local SQLite history, debounced autosave. Coalesced streaming. Backend manager UI with LAN autodiscovery. PWA build shipping alongside native.

## Phase 2 - One inbox

ComfyUI and A1111/Forge image adapters. Inline image generation inside a chat thread. Simple generate form by default, raw ComfyUI graph JSON import/export one tap away (SwarmUI's dual-tab lesson). Media on disk, referenced from the DB.

## Phase 3 - Breadth

Anthropic, Gemini, Grok, Meta Llama API, NVIDIA NIM, aggregator routing with key rotation. InvokeAI. Character/persona cards, World Info, Author's Note mapped onto koboldcpp's native primitives. Prompt and workflow presets.

## Phase 4 - Ecosystem

Plugin runtime GA, permission review UI, signed community hub index, plugin dev CLI and template. First-party plugins ported out of core to prove the API is real.

## Phase 5 - Video and sync

Video backends (Wan-class via ComfyUI graphs first, then direct adapters). Optional user-owned sync: bring-your-own cloud storage or a self-hosted sync server. Never a mandatory account.
