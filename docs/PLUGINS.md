# Plugins

Base install stays small. Plugins are fetched on demand, run sandboxed, and can be disabled or removed individually.

## Manifest

```json
{
  "id": "com.example.hello",
  "name": "Hello",
  "version": "1.0.0",
  "apiVersion": 1,
  "entry": "index.js",
  "description": "Adds a /hello slash command.",
  "author": "example",
  "license": "MIT",
  "permissions": ["ui:command"],
  "contributes": { "commands": [{ "name": "hello", "title": "Say hello" }] }
}
```

## Permissions

| Permission | Grants |
|---|---|
| `ui:command` | Register slash commands |
| `ui:panel` | Render a settings or sidebar panel |
| `ui:message-renderer` | Custom rendering for a message content type |
| `backend:register` | Contribute a backend adapter |
| `backend:invoke` | Call the capability router |
| `net:fetch` | Network access, restricted to `allowedHosts` in the manifest |
| `storage:local` | A namespaced key-value store |

Anything not declared is unavailable. The worker has no ambient `fetch`, `XMLHttpRequest`, `localStorage`, or `importScripts`; the host revokes them before running plugin code and every capability arrives over the RPC bridge.

## Lifecycle

`install -> verify manifest -> user reviews permissions -> enable -> worker spawn -> activate() -> ... -> deactivate() -> terminate`

A plugin that throws during `activate()` is auto-disabled with the error surfaced, not silently retried. A plugin that fails to respond to a ping within 5s is terminated.

## Community hub

The hub is a static, signed JSON index (mirrorable, forkable, no account needed to read). Entries carry an id, semver, the manifest, a content hash, and a source URL. Installation verifies the hash before the worker spawns. Self-hosted and local-file installs are first-class, never gated behind the official index.
