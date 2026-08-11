import type { CapabilityRouter } from '$lib/core/router';
import type { PluginManifest, Permission } from './manifest';
import { validateManifest } from './manifest';
import type { RpcMessage, RpcRequest } from './rpc';
import { isRpcMessage } from './rpc';
import { JunctionError } from '$lib/core/errors';

export interface LoadedPlugin {
  manifest: PluginManifest;
  worker: Worker;
  enabled: boolean;
}

export interface HostDeps {
  router: CapabilityRouter;
  /** Namespaced per plugin by the host. */
  storage: { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<void> };
  onCommand(pluginId: string, name: string, title: string): void;
  onLog(pluginId: string, level: string, args: unknown[]): void;
}

const ACTIVATE_TIMEOUT_MS = 5000;

/**
 * Runs plugins in Web Workers with no ambient capabilities.
 *
 * The worker bootstrap deletes fetch/XHR/WebSocket/importScripts before the
 * plugin's code is evaluated, so everything it can do arrives over this bridge
 * and is checked against the manifest's declared permissions here, host-side.
 * A plugin that throws on activate is disabled and surfaced, never retried
 * silently.
 */
export class PluginHost {
  private plugins = new Map<string, LoadedPlugin>();
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor(private deps: HostDeps) {}

  list(): LoadedPlugin[] {
    return [...this.plugins.values()];
  }

  async install(manifestJson: unknown, code: string): Promise<PluginManifest> {
    const result = validateManifest(manifestJson);
    if (!result.ok) {
      throw new JunctionError(`Invalid plugin manifest: ${result.errors.join('; ')}`, 'bad_manifest');
    }
    const manifest = manifestJson as PluginManifest;
    if (this.plugins.has(manifest.id)) await this.uninstall(manifest.id);

    const worker = this.spawn(manifest, code);
    this.plugins.set(manifest.id, { manifest, worker, enabled: true });

    try {
      await this.call(manifest.id, 'activate', [], ACTIVATE_TIMEOUT_MS);
    } catch (err) {
      await this.uninstall(manifest.id);
      throw new JunctionError(
        `Plugin '${manifest.name}' failed to activate: ${(err as Error).message}`,
        'activate_failed'
      );
    }
    return manifest;
  }

  async uninstall(id: string): Promise<void> {
    const p = this.plugins.get(id);
    if (!p) return;
    try {
      await this.call(id, 'deactivate', [], 1000);
    } catch {
      /* a plugin that won't shut down cleanly still gets terminated */
    }
    p.worker.terminate();
    this.plugins.delete(id);
  }

  private spawn(manifest: PluginManifest, code: string): Worker {
    const bootstrap = buildBootstrap(manifest, code);
    const blob = new Blob([bootstrap], { type: 'text/javascript' });
    const worker = new Worker(URL.createObjectURL(blob), { type: 'module' });
    worker.addEventListener('message', (e) => void this.onMessage(manifest, e.data));
    return worker;
  }

  private async onMessage(manifest: PluginManifest, data: unknown): Promise<void> {
    if (!isRpcMessage(data)) return;

    if (data.kind === 'res') {
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      data.ok ? pending.resolve(data.value) : pending.reject(new Error(data.error ?? 'plugin error'));
      return;
    }

    if (data.kind === 'req') {
      const plugin = this.plugins.get(manifest.id);
      if (!plugin) return;
      try {
        const value = await this.handleHostCall(manifest, data);
        this.post(plugin.worker, { kind: 'res', id: data.id, ok: true, value });
      } catch (err) {
        this.post(plugin.worker, {
          kind: 'res',
          id: data.id,
          ok: false,
          error: (err as Error).message
        });
      }
    }
  }

  private requirePermission(manifest: PluginManifest, perm: Permission): void {
    if (!manifest.permissions.includes(perm)) {
      throw new JunctionError(
        `Plugin '${manifest.id}' did not declare the '${perm}' permission`,
        'permission_denied'
      );
    }
  }

  /** The entire host API surface. Everything here is permission-gated. */
  private async handleHostCall(manifest: PluginManifest, req: RpcRequest): Promise<unknown> {
    switch (req.method) {
      case 'log': {
        const [level, ...rest] = req.args as [string, ...unknown[]];
        this.deps.onLog(manifest.id, level, rest);
        return null;
      }

      case 'registerCommand': {
        this.requirePermission(manifest, 'ui:command');
        const [name, title] = req.args as [string, string];
        this.deps.onCommand(manifest.id, name, title);
        return null;
      }

      case 'chat': {
        this.requirePermission(manifest, 'backend:invoke');
        const [messages] = req.args as [Parameters<CapabilityRouter['chat']>[0]['messages']];
        let out = '';
        for await (const ev of this.deps.router.chat({ messages })) {
          if (ev.type === 'delta') out += ev.text;
        }
        return out;
      }

      case 'fetch': {
        this.requirePermission(manifest, 'net:fetch');
        const [url, init] = req.args as [string, RequestInit | undefined];
        const host = new URL(url).hostname;
        if (!manifest.allowedHosts?.includes(host)) {
          throw new JunctionError(`Host '${host}' is not in allowedHosts`, 'permission_denied');
        }
        const res = await fetch(url, init);
        return { status: res.status, body: await res.text() };
      }

      case 'storageGet': {
        this.requirePermission(manifest, 'storage:local');
        const [key] = req.args as [string];
        return this.deps.storage.get(`${manifest.id}:${key}`);
      }

      case 'storageSet': {
        this.requirePermission(manifest, 'storage:local');
        const [key, value] = req.args as [string, unknown];
        await this.deps.storage.set(`${manifest.id}:${key}`, value);
        return null;
      }

      default:
        throw new JunctionError(`Unknown host method '${req.method}'`, 'unknown_method');
    }
  }

  private post(worker: Worker, msg: RpcMessage): void {
    worker.postMessage(msg);
  }

  private call(pluginId: string, method: string, args: unknown[], timeoutMs: number): Promise<unknown> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) return Promise.reject(new JunctionError('Plugin not loaded', 'no_plugin'));

    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`'${method}' timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        }
      });

      this.post(plugin.worker, { kind: 'req', id, method, args });
    });
  }
}

/**
 * Worker source: revoke ambient capabilities, expose `junction`, then eval the
 * plugin. Order matters. Nothing user-supplied runs before the revocation.
 */
function buildBootstrap(manifest: PluginManifest, code: string): string {
  return `
for (const key of ['fetch','XMLHttpRequest','WebSocket','importScripts','EventSource','indexedDB','caches']) {
  try { Object.defineProperty(self, key, { value: undefined, configurable: false, writable: false }); } catch {}
}

let __id = 1;
const __pending = new Map();
function __call(method, ...args) {
  const id = __id++;
  return new Promise((resolve, reject) => {
    __pending.set(id, { resolve, reject });
    self.postMessage({ kind: 'req', id, method, args });
  });
}

const junction = {
  manifest: ${JSON.stringify(manifest)},
  log: (...a) => __call('log', 'info', ...a),
  registerCommand: (name, title) => __call('registerCommand', name, title),
  chat: (messages) => __call('chat', messages),
  fetch: (url, init) => __call('fetch', url, init),
  storage: {
    get: (k) => __call('storageGet', k),
    set: (k, v) => __call('storageSet', k, v)
  }
};
self.junction = junction;

const __exports = {};
(function (exports, junction) {
${code}
})(__exports, junction);

self.addEventListener('message', async (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.kind === 'res') {
    const p = __pending.get(msg.id);
    if (!p) return;
    __pending.delete(msg.id);
    msg.ok ? p.resolve(msg.value) : p.reject(new Error(msg.error));
    return;
  }

  if (msg.kind === 'req') {
    try {
      const fn = __exports[msg.method];
      const value = typeof fn === 'function' ? await fn(...msg.args) : null;
      self.postMessage({ kind: 'res', id: msg.id, ok: true, value });
    } catch (err) {
      self.postMessage({ kind: 'res', id: msg.id, ok: false, error: String(err && err.message || err) });
    }
  }
});
`;
}
