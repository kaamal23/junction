# Project Brief: A Unified, Lightweight, Extensible AI Front-End
### (Working name: "Junction" — connects text, image, and video generation in one thin client)

**Purpose of this document:** This is a research-grounded product & technical specification meant to be handed to an AI coding agent (or a team of them) to actually build the tool. It covers (1) what exists today and what users love/hate about it, (2) the product vision and non-negotiable design principles that follow from that research, (3) a recommended architecture and framework choice with justification, (4) the plugin/addon and community-hub system design, (5) a phased feature roadmap, and (6) open decisions the builder(s) will need to make.

---

## 1. The Problem Statement (as given)

Existing tools force a trade-off:
- **Open WebUI** — very feature-rich, but heavy (Docker + Python/FastAPI + Svelte stack, SQLite by default, spawns many worker processes, commonly reported idle RAM in the 500MB–1GB+ range on constrained hardware like a Raspberry Pi, with open GitHub issues about high idle CPU/RAM and a documented performance-tuning guide that exists specifically because default behavior is heavy). It's built for self-hosted server deployment, not for running comfortably as a lightweight client on a phone.
- **SillyTavern** — extremely deep for roleplay/character-driven chat (character cards, World Info, group chats, huge connector list including OpenAI/Anthropic/Gemini/Ollama/KoboldAI), but it is explicitly a roleplay-first frontend, is Node.js-based, and reviewers consistently describe it as "power-user territory" with a real setup/installation barrier for average users.
- **ComfyUI / Automatic1111 / Forge / InvokeAI / SwarmUI** — the image/video side is fragmented across tools with different philosophies: node-graph power (ComfyUI), tab-based simplicity (A1111, now legacy/stalled), a faster A1111-compatible successor (Forge/Forge Neo), and canvas-first creative workflows (InvokeAI). None of these is a general text+image+video **chat-style** client, and none is designed to be a lightweight mobile app.
- **Text-gen backends** (llama.cpp server, Ollama, koboldcpp, LM Studio, vLLM) each expose different APIs and have different strengths — there is no single obviously-correct backend, which is exactly why a good front-end must be backend-agnostic.

There is no existing tool that is simultaneously: (a) a unified chat-and-media UI spanning text + image + video, (b) genuinely lightweight enough to run smoothly as a client on an average phone, (c) backend-agnostic across local engines (llama.cpp, Ollama, koboldcpp, ComfyUI, A1111/Forge, InvokeAI) and cloud APIs (OpenAI, Anthropic, Gemini, Grok, Meta Llama API, NVIDIA NIM, OpenRouter-style aggregators), and (d) extensible via a community plugin ecosystem without bloating the base install.

That gap is what this project targets.

---

## 2. Research Findings: What Existing Tools Get Right and Wrong

### 2.1 Chat / text front-ends

| Tool | Praised for | Criticized for |
|---|---|---|
| **Open WebUI** | Enormous feature surface (RAG, code interpreter, image-gen tab, pipelines/functions plugin system, multi-user admin, MCP support), OpenAI-compatible, active development | Heavy idle resource use even doing nothing (multiple worker processes, ~0.5–1GB+ RAM reported on Raspberry Pi-class hardware); SQLite not viable at scale, Postgres "mandatory" for multi-user; real-time chat-save and token-by-token streaming create DB/CPU load unless manually tuned; fundamentally a **server** app (Docker), not a lightweight client; documented CVEs around resource exhaustion |
| **SillyTavern** | Best-in-class character-card/roleplay ecosystem, huge connector list (cloud + local), total control, no filters, strong extensions | Real setup friction ("hour wasted on CUDA errors"), power-user learning curve, mobile support historically weak (only recently patched), roleplay-first design leaks into everything else (not a general-purpose assistant UI) |
| **Cherry Studio** | Best example of a **universal multi-provider client** done well: one app, all major providers pre-configured (OpenAI/Anthropic/Gemini/Perplexity/etc.), MCP marketplace, 300+ prebuilt "assistants," image-gen bolted into the same chat window, API-key rotation to dodge rate limits, works with any OpenAI/Gemini/Anthropic-compatible endpoint (so unofficial aggregators work too) | Built on Electron → same heavyweight-runtime problem as everything else in this space; desktop-only in practice; closed plugin distribution model is less "marketplace," more "bundled features" |
| **Ollama** | Dead-simple onboarding, single binary, huge community/model-library gravity, OpenAI-compatible endpoint | 3–27% slower than raw llama.cpp in various benchmarks due to its Go wrapper layer; hides tuning knobs behind env vars/Modelfiles; "too limited" for power users |
| **llama.cpp server** | Fastest, most controllable, OpenAI-compatible `/v1/...` and native endpoints, actively developed reference implementation | Raw — no model manager, no UI, requires you to know what you're doing |
| **koboldcpp** | Single portable executable, zero install, consistently benchmarked *faster* than Ollama and dramatically faster than LM Studio in community tests; exposes both a native Kobold API and an OpenAI-compatible API; purpose-built context features (World Info, Author's Note, Memory, ContextShift to avoid reprocessing) that are exactly the primitives a roleplay/long-context UI needs | Still fairly power-user framed; UI (KoboldAI Lite) is dated |
| **LM Studio** | Most beginner-friendly GUI, polished model browser | Closed-source; measurably slower than koboldcpp/llama.cpp server in throughput benchmarks; settings split across multiple panels |
| **Jan, GPT4All, AnythingLLM, LocalAI** | Various niches — offline doc Q&A (GPT4All's LocalDocs), one-endpoint-for-many-backends routing (LocalAI) | Smaller communities, narrower scope than Cherry Studio/Open WebUI |

**Cross-cutting lesson #1:** Every serious local-AI power user ends up running *several* of these tools side by side because none of them does everything — but the ones people actually love running long-term (koboldcpp, llama.cpp server) are the leanest, single-purpose, protocol-first ones. Heaviness correlates almost perfectly with "runs great on a beefy always-on server," and leanness correlates with "I'd actually run this on a laptop or phone." **A lightweight client must not try to be an inference engine itself — it must be a excellent, thin orchestrator over engines that already exist.**

**Cross-cutting lesson #2:** The tools people rate highest for *flexibility* (SillyTavern, Cherry Studio) win specifically because they support many backends through swappable connector configs, not because they reinvent inference. The connector list *is* the product.

**Cross-cutting lesson #3:** Nobody has cracked "one app, many providers, AND lightweight, AND mobile-capable." Cherry Studio and Open WebUI both chose Electron/Docker-class heaviness in exchange for feature breadth. SillyTavern chose Node.js + browser UI and only recently patched mobile usability. This is the actual open lane.

### 2.2 Image / video generation front-ends

| Tool | Praised for | Criticized for |
|---|---|---|
| **ComfyUI** | Node-graph = fully reproducible, git-diffable pipelines (workflow is literally a JSON file embedded in the output PNG — drag the image back in and the whole graph reloads); lowest VRAM/fastest on complex multi-stage pipelines because it only re-executes changed nodes; first to support new model architectures (Flux, video models) — usually within days; has a locked-down "App Mode" (shipped 2026) for handing a simplified UI to non-technical users while devs keep the graph; has a first-class **HTTP/WebSocket API** that's the de-facto standard other tools build on | Steep learning curve — a real workflow can have 20–40 nodes and wires; "onboarding tax" of 2–4 weeks before fluency; visually overwhelming for newcomers |
| **Automatic1111 (A1111)** | Historically the reference implementation, biggest extension ecosystem ever built for SD | Development has stalled (last real release Feb 2025); no native Flux/SD3.5 support; highest VRAM usage of the major options; explicitly called "legacy" by 2026 comparisons — new installs are discouraged |
| **Forge / Forge Neo** | The practical A1111 successor: same tab UI and extension mental model, 10–75% faster, native Flux/GGUF/NF4 quantization support, much lower VRAM, active development (adds Wan 2.2 video, RTX 50-series support) | Still a monolithic Gradio-style app, not an API-first design the way ComfyUI is |
| **InvokeAI** | Canvas-first UX (generation, inpainting, outpainting, layers all in one spatial workspace) — best fit for artists/illustrators who think in layers, not nodes; multi-user workspace support | Smaller extension ecosystem than the other two camps |
| **SwarmUI** | The most relevant precedent for this project: a modular **shell** that gives beginners a simple generate tab while exposing a full Comfy-style node tab underneath for power users — same backend, two skill levels of UI | Still beta-flavored, smaller community, tightly coupled to the Stable Diffusion ecosystem specifically |

**Cross-cutting lesson #4:** ComfyUI's core insight — *the workflow/graph is a portable, shareable, versionable JSON artifact, and the engine exposes a clean HTTP/WS API separate from its own UI* — is exactly the integration point a new lightweight client should build on, rather than trying to reimplement node editing. Treat ComfyUI (and A1111/Forge's `/sdapi/v1/...` REST API) as **backends to call**, the same way llama.cpp/Ollama/koboldcpp are backends to call for text.

**Cross-cutting lesson #5:** SwarmUI's "simple tab + power tab over the same engine" pattern is the correct UX model for a tool that wants both an average mobile user and a ComfyUI power user to be happy with the same app.

### 2.3 Frameworks for "extremely lightweight, runs on an average mobile"

Key reframe from the research: because this app's job is to be a **client that talks to backends running elsewhere** (a home server, a desktop with a GPU, or cloud APIs) rather than an inference engine itself, "lightweight" here mainly means *lightweight UI runtime, low idle memory, small install size, fast cold start* — not "runs a 7B model on a phone CPU." That materially changes the framework calculus versus, say, on-device inference apps.

| Option | Fit for this project |
|---|---|
| **Tauri 2.0** | Rust backend + the **OS's built-in WebView** (WKWebView on iOS, Chromium WebView on Android, WebView2/WebKitGTK on desktop) instead of bundling Chromium like Electron. Result: reported bundle sizes of ~2.5–10MB (vs. Electron's 80–150MB) and idle memory around 30–40MB (vs. Electron's 200–300MB). As of 2.0+ it officially targets **iOS and Android in addition to Windows/macOS/Linux from one codebase** — the only framework in this comparison set that covers all six targets with a single lightweight app shell. Frontend can be any web stack (React/Vue/Svelte), so the plugin ecosystem can be built in familiar web tech. Tradeoffs: mobile support is comparatively young (2024+), the plugin/native-API ecosystem on mobile is smaller than Electron's, and Rust hiring/expertise costs more than JS — but this project's own plugins won't need deep Rust, only the thin native shell does. |
| **Electron** (what Open WebUI's ecosystem tooling and Cherry Studio use) | Mature, huge plugin/native-module ecosystem, but explicitly the heavy option this project is trying to avoid (desktop-only, no mobile path, 80-150MB+ bundles, 200-300MB idle RAM) |
| **Flutter** | Best raw rendering/animation benchmarks (consistently 60fps in heavy-list tests, Impeller engine), single Dart codebase across mobile+desktop+web, but you lose the "write plugins in ordinary web tech" advantage that a JS/web-based plugin marketplace depends on, and app size/runtime is heavier than Tauri's WebView approach |
| **React Native / Expo** | Best mobile-first developer experience and ecosystem maturity, "start here unless you have a reason not to" is common 2026 advice for **mobile-primary** apps — but weaker desktop story, and average FPS benchmarks trail Flutter |
| **Progressive Web App (PWA)** | Zero install, works instantly on any phone browser, trivially lightweight, and is exactly how SillyTavern is often used remotely today (point a phone browser at a home-hosted instance). Should be supported as a fallback/companion mode regardless of which native shell is chosen. |

**Recommendation:** Build the core client with **Tauri 2.x**, frontend in a lightweight web framework (Svelte or SolidJS recommended over React for smaller runtime and faster rendering on low-end devices — both integrate cleanly with Tauri). Ship the same web frontend as a **PWA build** for zero-install/browser use and for platforms Tauri mobile doesn't yet cover well. This gives:
- One shared codebase for UI logic, backend adapters, and the plugin API surface (all just web tech).
- A genuinely small native shell on every platform including mobile.
- A safety-net PWA mode from day one, which also matches how the target audience already uses SillyTavern remotely.

This should be validated with a throwaway prototype (a minimal chat screen + one backend adapter) before committing, since Tauri's mobile toolchain is the newest, least-proven part of this stack.

### 2.4 Cloud / hosted provider landscape to support

Beyond the two local engine families (llama.cpp-based: llama.cpp server, Ollama, koboldcpp, LM Studio; and image/video: ComfyUI, A1111/Forge, InvokeAI), the connector layer should ship first-party adapters for:
- **OpenAI-compatible** (OpenAI itself, and the many providers — including local engines — that mimic its `/v1/chat/completions` schema; this compatibility is why Cherry Studio and SillyTavern can support so many providers cheaply)
- **Anthropic API** (Claude models, Messages API)
- **Google Gemini API**
- **xAI Grok API**
- **Meta Llama API** (Meta's own hosted Llama endpoint, distinct from self-hosting Llama weights locally)
- **NVIDIA NIM** (self-hosted or NVIDIA-hosted inference microservices, OpenAI-compatible surface)
- **Aggregators** (OpenRouter-style multi-model routers) — supporting these essentially gives access to dozens more providers for free once the OpenAI-compatible adapter exists.

Because most of these speak an OpenAI-compatible or near-compatible schema, **one well-built "generic OpenAI-compatible" adapter plus a handful of provider-specific auth/quirk shims** covers the majority of this list cheaply — this is the same trick Cherry Studio and Open WebUI both rely on.

---

## 3. Product Vision & Design Principles

1. **Thin client, fat backends.** The app never runs inference itself. It renders UI, manages sessions/history/config, and speaks each backend's native protocol (or a normalized internal one) over HTTP/WebSocket. This is what makes "runs on an average mobile" achievable at all.
2. **One inbox for text, image, and video.** A single conversation/canvas can mix a text turn from an LLM with an inline image-gen call to ComfyUI/A1111/InvokeAI and (later) a video-gen call, the way a person actually works creatively — not three separate apps.
3. **Backend-agnostic by construction.** Every capability (chat completion, image generation, model listing, embeddings) is defined as an internal interface with adapters underneath. Day one adapters: llama.cpp server, Ollama, koboldcpp (text); ComfyUI, A1111/Forge (image); OpenAI-compatible generic, Anthropic, Gemini (cloud). Everything else — Grok, Meta Llama API, NVIDIA NIM, InvokeAI, video backends — follows the same interface and can ship slightly later or as plugins.
4. **Local-first data.** Conversations, character/persona cards, prompt presets, and workflow presets are stored locally (SQLite/IndexedDB depending on shell) with optional user-controlled sync (e.g., to their own cloud storage or a self-hosted sync server) — never a mandatory account.
5. **Plugins extend, they don't bloat the base.** The base install stays small; plugins are fetched, sandboxed, and can be disabled/removed individually. This directly answers the "addons will make it heavier, but the base tool should stay light" requirement.
6. **Progressive disclosure of power.** Default UI is simple (SwarmUI's lesson): a clean chat view and a simple image-gen panel. Power features (raw ComfyUI graph embedding, sampler-level controls, character-card World Info, JSON workflow editing) are one tap away, not the default surface.
7. **No dark patterns, no forced telemetry.** Given the target audience overlaps heavily with the privacy-motivated local-AI/roleplay community (explicitly cited as a reason people choose SillyTavern/koboldcpp over cloud apps), this is a trust requirement, not a nice-to-have.

---

## 4. Recommended Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Shell (Tauri 2.x)                 │
│   also buildable as: PWA (browser), future: RN/Flutter shell │
│                                                                │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │  Chat/Canvas  │  │  Model &     │  │  Plugin Runtime    │  │
│  │  UI (Svelte)  │  │  Backend     │  │  (sandboxed JS,    │  │
│  │               │  │  Manager UI  │  │  manifest-driven)  │  │
│  └──────┬───────┘  └──────┬───────┘  └─────────┬──────────┘  │
│         └──────────────┬──┴────────────────────┘             │
│                         │                                     │
│              ┌──────────▼───────────┐                         │
│              │   Adapter Layer /     │  <- normalized internal │
│              │   Capability Router   │     schema for chat,    │
│              └──┬────┬────┬────┬────┘     image, video, embed │
│                 │    │    │    │                               │
│   ┌─────────────┘  ┌─┘    └─┐  └──────────────┐                │
│   ▼                ▼        ▼                 ▼                │
│ llama.cpp/Ollama/  ComfyUI/A1111/  OpenAI-compat/  Local SQLite │
│ koboldcpp adapters Forge/InvokeAI  Anthropic/Gemini/ + optional │
│ (HTTP + WS)        adapters (HTTP+WS) Grok/NIM adapters  sync   │
└─────────────────────────────────────────────────────────────┘
                 │                        │
   ┌─────────────▼──────┐    ┌────────────▼─────────────┐
   │ Local/LAN backends   │    │ Cloud provider APIs       │
   │ (same device, home   │    │ (OpenAI, Anthropic,       │
   │  server, or LAN PC)  │    │  Gemini, Grok, Meta, NIM) │
   └───────────────────────┘    └───────────────────────────┘
```

**Adapter interface (conceptual, not final code):**
- `TextBackend`: `listModels()`, `chatComplete(messages, params, stream)`, `tokenize()`, `embed()` — implemented for llama.cpp server (`/v1/chat/completions`, `/completion`), Ollama (`/api/chat`, `/api/generate`), koboldcpp (native Kobold API + OpenAI-compatible), and each cloud provider.
- `ImageBackend`: `listModels/checkpoints()`, `txt2img()`, `img2img()`, `inpaint()`, `getQueueStatus()`, `getResult()` — implemented for ComfyUI (submit a workflow JSON to its HTTP/WS API, poll/stream progress), A1111/Forge (`/sdapi/v1/txt2img` etc.), InvokeAI, later video backends.
- `WorkflowBackend` (ComfyUI-specific superset): allows importing/exporting a raw ComfyUI graph JSON, so power users can drop in community workflows unmodified, while the simple UI only ever exposes a curated subset of nodes/params as a form (mirrors ComfyUI's own "App Mode" and SwarmUI's dual-tab model).
- All connections are user-configured endpoints (URL + optional API key), auto-discovered on LAN where possible (e.g., mDNS/simple port probing for a locally running Ollama/koboldcpp/ComfyUI), never hardcoded to "the cloud."

**Storage:** local SQLite (via Tauri's SQL plugin) for conversations, characters/personas, presets, plugin registry/state. Media (generated images/video) stored as files with DB references, not blobs in the DB, to keep the DB itself light — a direct lesson from Open WebUI's documented database-bloat problems with real-time chat saves.

**Streaming:** all text generation and image-gen progress should stream via SSE/WebSocket into the UI incrementally, but the client should batch/coalesce UI updates (don't re-render on every token the way Open WebUI's naive default does) — this is explicitly called out in Open WebUI's own performance docs as a resource-usage cause, and mobile devices/batteries are far more sensitive to this than a server is.

---

## 5. Plugin / Addon & Community Hub Design

Goal: base app stays small; a rich ecosystem lives outside the core binary, discoverable in-app, safe by default.

**Prior art to borrow from (researched patterns, not this project's own tools):**
- **Obsidian-style plugins:** JSON manifest + sandboxed JS, browsable "community plugins" list inside the app, one-click install, no rebuild required, plugin can add panels/commands/settings.
- **VS Code extension marketplace:** strong versioning, permission declarations, ratings/reviews, auto-update.
- **Cherry Studio's MCP Marketplace / 300+ assistants:** proof that a marketplace-inside-a-lightweight(ish)-client model works for AI tooling specifically, and that "assistant presets" (prompt+config bundles) are a lightweight, very popular plugin category on their own.
- **ComfyUI custom nodes:** proof that even a fairly technical, node-level plugin ecosystem can thrive around an AI generation tool when the core app exposes a clean extension API.

**Plugin categories to support from day one:**
1. **Backend adapters** — add support for a new inference engine/API without touching core code (this is how Grok/Meta/NIM/InvokeAI/video-gen backends should ship if not in the initial core set).
2. **Assistant/persona/character packs** — prompt + config bundles (SillyTavern character cards should be importable directly, given how large that ecosystem already is).
3. **Workflow packs** — importable ComfyUI graphs / A1111 presets curated for the simple UI.
4. **UI panels/tools** — e.g., a token-usage dashboard, a RAG/document-chat panel, a translation panel.
5. **Themes.**

**Plugin manifest (conceptual):**
```json
{
  "id": "com.example.my-plugin",
  "name": "My Plugin",
  "version": "1.2.0",
  "type": "backend-adapter | assistant-pack | workflow-pack | ui-panel | theme",
  "permissions": ["network:custom-endpoint", "storage:plugin-scoped"],
  "entry": "index.js",
  "minAppVersion": "1.0.0"
}
```
- Plugins run in a **sandboxed context** (e.g., an isolated WebView/iframe or a restricted JS runtime) with an explicit, minimal permission model — no filesystem/network access beyond what's declared, similar in spirit to Tauri's own ACL system for its native APIs. This directly addresses the security lesson from the research (compromised self-hosted AI tools have historically had "your entire machine" as attack surface when sandboxing was skipped — the comparison of agent-tool attack surface vs. a scoped chat UI's attack surface in the research is instructive here).
- **Community hub** = an in-app browsable registry (own hosted index + allow custom/community-run registries, mirroring how SillyTavern/ComfyUI communities already share JSON workflows and character cards informally). Include ratings, install counts, "works with backend X" tags, and a report/flag mechanism.
- Core app must remain fully usable with **zero plugins installed** — plugins are additive, never load-bearing for basic chat/image-gen.

---

## 6. Feature Roadmap

**Phase 0 — Prototype/validate:**
- Tauri 2.x shell + Svelte frontend, minimal chat screen.
- One text adapter (llama.cpp server or Ollama) + one image adapter (ComfyUI via its API).
- Validate mobile build size/RAM on a genuinely low-end Android device before committing further.

**Phase 1 — MVP:**
- Text adapters: llama.cpp server, Ollama, koboldcpp, OpenAI-compatible generic, Anthropic, Gemini.
- Image adapter: ComfyUI (graph import/export + curated simple form), A1111/Forge REST API.
- Unified chat UI with streaming, model switcher, per-conversation backend selection.
- Local storage (SQLite), conversation history, basic system-prompt/persona presets.
- Simple settings for endpoint URLs + API keys, LAN auto-discovery for local backends.
- PWA build alongside native builds.

**Phase 2 — Feature depth:**
- Character-card import (SillyTavern-compatible format) + basic World Info/memory equivalent.
- InvokeAI adapter; additional cloud adapters (Grok, Meta Llama API, NVIDIA NIM).
- Plugin runtime + first-party plugin examples (one backend-adapter plugin, one assistant-pack plugin) to prove the API.
- RAG/document chat as a bundled or first-party plugin (not core, per the "keep base light" principle).

**Phase 3 — Ecosystem:**
- Community hub (browse/install/rate plugins in-app).
- Video-gen backend support (ComfyUI video workflows, e.g. Wan/Hunyuan-class nodes) as adapters.
- Multi-device sync (opt-in, user-controlled).
- Power-mode: raw ComfyUI graph editor embedded for advanced users, mirroring the SwarmUI dual-tab pattern.

---

## 7. Non-Functional Requirements

- **Cold start:** target under ~2s on a mid/low-end Android phone for the native shell.
- **Idle memory:** target under ~80–120MB on mobile with zero plugins loaded (well under Electron-class baselines, in the neighborhood Tauri's architecture makes achievable).
- **Network resilience:** local backends should work fully offline-from-cloud (LAN-only), with graceful reconnect/backoff, since this is a core reason people choose local-first tools.
- **Battery-aware streaming:** coalesce token/progress updates (don't re-render per token) specifically because this was a documented resource complaint in the closest existing analog (Open WebUI).
- **Security:** plugin sandboxing + explicit permissions (Section 5); never execute arbitrary plugin code with full native privileges by default.
- **Accessibility & i18n:** should not be an afterthought given the roleplay/creative-writing audience skews global and community-driven (as seen in SillyTavern/koboldcpp/ComfyUI communities).

---

## 8. Open Decisions for the Build Team

1. **Tauri mobile maturity risk** — validate with a Phase 0 prototype before fully committing; have the PWA build as a proven fallback if native mobile friction is too high.
2. **Frontend framework** — Svelte vs SolidJS vs lean React (Preact) for the smallest runtime; needs a quick bake-off.
3. **Plugin sandbox mechanism** — WebView-in-WebView/iframe isolation vs. a restricted JS interpreter (e.g., QuickJS) — security/perf tradeoffs need a spike.
4. **Character-card / World Info compatibility** — decide exact SillyTavern format compatibility level (full parity vs. "import the common fields").
5. **Community hub hosting** — self-hosted registry vs. federated/community-run registries (federated better matches the ethos of this audience but is more engineering).
6. **Video-gen scope** — which backend(s) first (ComfyUI video nodes are the obvious Phase 3 starting point given ComfyUI's day-zero support pattern noted in research).

---

## 9. Sources Consulted

- Open WebUI performance docs (docs.openwebui.com/troubleshooting/performance)
- Open WebUI GitHub issues/discussions on CPU/RAM usage (#23962, #18728, discussion #2583)
- SillyTavern reviews (weavai.app, flirton.ai)
- ComfyUI vs A1111 vs Forge vs InvokeAI vs SwarmUI comparisons (offlinecreator.com, local-llm.net, aifoss.dev)
- llama.cpp vs Ollama vs koboldcpp vs LM Studio comparisons (inventivehq.com, atomic.chat, llama-cpp.com, docs.bswen.com, daily.dev/xda-developers, huggingface.co benchmark post)
- Cherry Studio reviews (computertech.co, GitHub CherryHQ/cherry-studio, SourceForge, alternativeto.net)
- Framework comparisons: Tauri vs Electron (tech-insider.org), Flutter/React Native/Capacitor/Tauri cost & performance analysis (oflight.co.jp), mobile framework guide (aidev.fit), cross-platform tools 2026 edition (codenote.net)

*(This document reflects information available as of August 2026 and should be spot-checked against each project's current docs before implementation, since local-AI tooling moves quickly.)*
