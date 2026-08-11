import { BackendUnreachableError, throwForStatus } from './errors';

export interface HttpOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  backendId?: string;
}

/**
 * One fetch wrapper for every adapter: timeout, abort chaining, normalized errors.
 *
 * In the Tauri shell this is swapped for the Rust HTTP passthrough at startup so
 * LAN requests aren't blocked by WebView CORS. See setTransport().
 */
let transport: typeof fetch = (...args) => fetch(...args);

export function setTransport(f: typeof fetch): void {
  transport = f;
}

export function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export async function request(url: string, opts: HttpOptions = {}): Promise<Response> {
  const { timeoutMs = 60_000, signal, backendId } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  const onAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await transport(url, {
      method: opts.method ?? 'GET',
      headers: {
        ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...opts.headers
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal
    });
    if (!res.ok) await throwForStatus(res, backendId);
    return res;
  } catch (err) {
    if (err instanceof Error && err.name === 'JunctionError') throw err;
    if (err instanceof TypeError) throw new BackendUnreachableError(url, backendId, err);
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function getJson<T>(url: string, opts: HttpOptions = {}): Promise<T> {
  const res = await request(url, opts);
  return (await res.json()) as T;
}

export async function postJson<T>(url: string, body: unknown, opts: HttpOptions = {}): Promise<T> {
  const res = await request(url, { ...opts, method: 'POST', body });
  return (await res.json()) as T;
}
