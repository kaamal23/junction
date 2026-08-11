# AGENTS.md

Instructions for AI coding agents working in this repo. Read this before touching anything.

## Prime directive

Junction is a **thin client**. If a change makes the client do inference, cache models, or grow a server, it is wrong. Push that work to a backend adapter.

## Hard rules

1. **No new runtime dependency without a note in `docs/DECISIONS.md`.** Bundle size is a feature. Budget: <2MB gzipped JS for the base app.
2. **Never import an adapter directly from UI code.** UI talks to `CapabilityRouter` only.
3. **Every backend is an adapter** implementing `TextBackend` / `ImageBackend` / `WorkflowBackend` in `src/lib/core/types.ts`. Do not special-case a provider in the router.
4. **Prefer the generic OpenAI-compatible adapter.** Most providers (OpenAI, Grok, NIM, aggregators, most local engines) only need an auth/quirk shim on top of it, not a new adapter.
5. **Stream, but coalesce.** Never re-render per token. Use `src/lib/core/stream.ts` batching (default 50ms frames).
6. **No blobs in SQLite.** Generated media goes to disk with a DB reference.
7. **No telemetry. No analytics. No phone-home.** Not behind a flag, not opt-out. Not present.
8. **Secrets never touch the DB in plaintext.** API keys go through the OS keychain via the Tauri shell; PWA falls back to an explicitly-labeled local store.

## Working agreement

- TypeScript strict. No `any` that survives review; use `unknown` + narrowing.
- Every adapter ships with a unit test that mocks fetch and asserts request shape + normalized output.
- Keep Svelte components dumb. Logic lives in `src/lib/core` and is testable without a DOM.
- Commit style: `feat(adapters): add InvokeAI image backend`.
- When adding an adapter, update: the adapter file, `src/lib/adapters/index.ts`, a test, and `docs/ADAPTERS.md`.

## Definition of done for a new adapter

- [ ] Implements the full interface (unsupported methods throw `NotSupportedError`, never return fake data)
- [ ] Streaming path implemented or explicitly declared unsupported in `capabilities`
- [ ] Errors normalized through `src/lib/core/errors.ts`
- [ ] Timeout + abort signal honored
- [ ] Unit test with mocked transport
- [ ] Listed in `docs/ADAPTERS.md` with the endpoints it calls

## Things that are explicitly out of scope

- Bundling an inference engine
- Building a node graph editor (embed ComfyUI's, import/export its JSON)
- Multi-user accounts, orgs, billing
- Server-side chat history
