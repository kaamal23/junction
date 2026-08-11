import type { BackendConfig } from './types';
import { request } from './http';

/**
 * Probe localhost / LAN for the engines people actually run.
 *
 * Deliberately dumb: a short-timeout GET against a known identifying endpoint.
 * mDNS would be nicer but isn't available in a WebView; the Tauri shell can
 * upgrade this later without changing the call site.
 */
export interface Probe {
  kind: string;
  label: string;
  port: number;
  path: string;
  /** Returns true if the response looks like this engine. */
  match: (body: string) => boolean;
}

export const PROBES: Probe[] = [
  {
    kind: 'ollama',
    label: 'Ollama',
    port: 11434,
    path: '/api/tags',
    match: (b) => b.includes('models')
  },
  {
    kind: 'llamacpp',
    label: 'llama.cpp server',
    port: 8080,
    path: '/props',
    match: (b) => b.includes('default_generation_settings') || b.includes('model_path')
  },
  {
    kind: 'koboldcpp',
    label: 'koboldcpp',
    port: 5001,
    path: '/api/extra/version',
    match: (b) => b.toLowerCase().includes('kobold')
  },
  {
    kind: 'comfyui',
    label: 'ComfyUI',
    port: 8188,
    path: '/system_stats',
    match: (b) => b.includes('system') || b.includes('devices')
  },
  {
    kind: 'a1111',
    label: 'A1111 / Forge',
    port: 7860,
    path: '/sdapi/v1/options',
    match: (b) => b.includes('sd_model_checkpoint') || b.includes('samples_format')
  }
];

export async function scan(host = 'http://localhost', timeoutMs = 1200): Promise<BackendConfig[]> {
  const found: Array<BackendConfig | null> = await Promise.all(
    PROBES.map(async (p) => {
      const baseUrl = `${host}:${p.port}`;
      try {
        const res = await request(`${baseUrl}${p.path}`, { timeoutMs });
        const body = await res.text();
        if (!p.match(body)) return null;
        return {
          id: `${p.kind}-local`,
          label: `${p.label} (local)`,
          kind: p.kind,
          baseUrl,
          enabled: true
        };
      } catch {
        return null;
      }
    })
  );
  return found.filter((c): c is BackendConfig => c !== null);
}
