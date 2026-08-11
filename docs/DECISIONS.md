# Decisions and open questions

## Decided

| # | Decision | Why |
|---|---|---|
| 1 | Tauri 2.x shell, Svelte 5 frontend | Only single-codebase option covering 6 targets at ~30-40MB idle; Svelte beats React on low-end devices |
| 2 | PWA is a first-class build target, not a fallback afterthought | De-risks Tauri mobile immaturity; matches how people already use SillyTavern remotely |
| 3 | Client never runs inference | The entire lightweight thesis depends on it |
| 4 | One generic OpenAI-compatible adapter + per-provider shims | Cheapest possible provider coverage |
| 5 | Media on disk, not blobs in SQLite | Open WebUI's documented DB bloat |
| 6 | Coalesced UI updates during streaming | Open WebUI's documented per-token render cost |
| 7 | Plugins in Web Workers with declared permissions | Extend without bloating or trusting |

## Open

- **Svelte 5 vs SolidJS.** Both fine. Svelte has the bigger contributor pool, which matters more for a plugin ecosystem than a few KB.
- **CORS on mobile.** LAN calls from a WebView to a home server may need the Rust HTTP passthrough on every platform, not just some. Measure in Phase 0.
- **Plugin distribution.** Signed static index is the plan, but who holds the signing key in an open-source project with no company behind it?
- **Character card compatibility.** Import SillyTavern V2/V3 cards? Strongly yes for adoption, but it drags roleplay-specific schema into core. Candidate for a first-party plugin instead.
- **Video is a moving target.** Wan 2.2 and friends ship through ComfyUI graphs faster than any direct API stabilizes. Lean on `WorkflowBackend` and resist writing direct video adapters too early.
- **Key storage in the PWA.** There is no keychain in a browser. Options: session-only keys, a passphrase-derived encrypted store, or refuse cloud keys in PWA mode entirely. Leaning passphrase-derived.
