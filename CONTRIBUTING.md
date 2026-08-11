# Contributing

## Setup

```bash
pnpm install
pnpm dev
pnpm test --watch
```

Native shell needs Rust stable + the Tauri prerequisites for your OS. Mobile targets need Xcode (iOS) or Android Studio + NDK.

## Adding a backend

1. Copy the closest adapter in `src/lib/adapters/`.
2. If the backend speaks `/v1/chat/completions`, extend `OpenAICompatibleTextBackend` instead of writing a new one.
3. Declare honest `capabilities` (streaming, tools, images, embeddings). The UI hides controls a backend can't do.
4. Add a test in `src/tests/` that mocks `fetch`.
5. Document endpoints in `docs/ADAPTERS.md`.

## Adding a plugin

See `docs/PLUGINS.md`. Plugins run in a Web Worker with no ambient network or filesystem access; everything goes through the host RPC bridge and requires a declared permission in `manifest.json`.

## Performance budget

PRs that regress any of these need a justification:

- Base JS bundle: <2MB gzipped
- Cold start to interactive: <1.5s on a mid-range Android device
- Idle memory: <80MB native shell
- Zero network requests at rest
