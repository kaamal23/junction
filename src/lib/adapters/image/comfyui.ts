import type {
  BackendCapabilities,
  BackendConfig,
  ImageRequest,
  ModelInfo,
  StreamEvent,
  WorkflowBackend
} from '$lib/core/types';
import { NO_CAPABILITIES } from '$lib/core/types';
import { getJson, joinUrl, postJson, request } from '$lib/core/http';
import { JunctionError } from '$lib/core/errors';
import { DEFAULT_TXT2IMG_GRAPH, applySimpleParams } from './comfy-graph';

/**
 * ComfyUI.
 *
 * The key insight we build on: the workflow graph is a portable JSON artifact
 * and the engine exposes a clean HTTP/WS API separate from its own UI. We do
 * not reimplement node editing. Simple mode patches a curated default graph;
 * power mode submits a community graph byte-for-byte unmodified.
 */
export class ComfyUIImageBackend implements WorkflowBackend {
  readonly id: string;
  readonly kind = 'comfyui';
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    txt2img: true,
    img2img: true,
    inpaint: true,
    video: true,
    workflows: true,
    streaming: true
  };

  private clientId = crypto.randomUUID();

  constructor(private config: BackendConfig) {
    this.id = config.id;
  }

  private url(path: string): string {
    return joinUrl(this.config.baseUrl, path);
  }

  private wsUrl(): string {
    const base = this.config.baseUrl.replace(/^http/, 'ws').replace(/\/+$/, '');
    return `${base}/ws?clientId=${this.clientId}`;
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await request(this.url('/system_stats'), { timeoutMs: 4000, signal, backendId: this.id });
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const info = await getJson<Record<string, { input?: { required?: Record<string, unknown> } }>>(
      this.url('/object_info/CheckpointLoaderSimple'),
      { signal, backendId: this.id, timeoutMs: 15_000 }
    );
    const required = info['CheckpointLoaderSimple']?.input?.required as
      | { ckpt_name?: [string[]] }
      | undefined;
    const names = required?.ckpt_name?.[0] ?? [];
    return names.map((n) => ({ id: n }));
  }

  generate(req: ImageRequest): AsyncIterable<StreamEvent> {
    const graph = applySimpleParams(structuredClone(DEFAULT_TXT2IMG_GRAPH), req);
    return this.runWorkflow(graph, req.signal);
  }

  /** Submit any graph and stream progress off the websocket. */
  async *runWorkflow(graph: unknown, signal?: AbortSignal): AsyncIterable<StreamEvent> {
    const socket = new WebSocket(this.wsUrl());
    const queue: StreamEvent[] = [];
    let notify: (() => void) | null = null;
    let closed = false;

    const push = (ev: StreamEvent) => {
      queue.push(ev);
      notify?.();
    };

    socket.addEventListener('message', (msg) => {
      if (typeof msg.data !== 'string') return; // binary preview frames, ignore for now
      try {
        const ev = JSON.parse(msg.data) as {
          type: string;
          data?: { value?: number; max?: number; node?: string | null; prompt_id?: string };
        };
        if (ev.type === 'progress' && ev.data?.max) {
          push({ type: 'progress', value: (ev.data.value ?? 0) / ev.data.max, label: 'sampling' });
        }
        if (ev.type === 'executing' && ev.data?.node === null) {
          closed = true;
          notify?.();
        }
      } catch {
        /* ignore malformed frames */
      }
    });

    socket.addEventListener('error', () => {
      push({ type: 'error', error: new JunctionError('ComfyUI websocket failed', 'ws', this.id) });
      closed = true;
      notify?.();
    });

    try {
      await waitOpen(socket);
      const { prompt_id } = await postJson<{ prompt_id: string }>(
        this.url('/prompt'),
        { prompt: graph, client_id: this.clientId },
        { signal, backendId: this.id, timeoutMs: 30_000 }
      );

      while (!closed) {
        if (queue.length === 0) {
          await new Promise<void>((resolve) => {
            notify = () => {
              notify = null;
              resolve();
            };
          });
        }
        while (queue.length) yield queue.shift()!;
        if (signal?.aborted) break;
      }
      while (queue.length) yield queue.shift()!;

      for (const uri of await this.collectOutputs(prompt_id, signal)) {
        yield { type: 'image', uri, mime: 'image/png' };
      }
      yield { type: 'done' };
    } finally {
      socket.close();
    }
  }

  private async collectOutputs(promptId: string, signal?: AbortSignal): Promise<string[]> {
    const history = await getJson<
      Record<
        string,
        {
          outputs?: Record<
            string,
            { images?: Array<{ filename: string; subfolder: string; type: string }> }
          >;
        }
      >
    >(this.url(`/history/${promptId}`), { signal, backendId: this.id, timeoutMs: 30_000 });

    const entry = history[promptId];
    const uris: string[] = [];
    for (const output of Object.values(entry?.outputs ?? {})) {
      for (const img of output.images ?? []) {
        const q = new URLSearchParams({
          filename: img.filename,
          subfolder: img.subfolder,
          type: img.type
        });
        uris.push(this.url(`/view?${q.toString()}`));
      }
    }
    return uris;
  }

  /**
   * ComfyUI embeds the whole graph in the output PNG's tEXt chunks, which is
   * why dragging an image back in restores the pipeline. Same trick here, so
   * users can import any community image and get its workflow.
   */
  async extractWorkflow(file: ArrayBuffer): Promise<unknown | null> {
    const bytes = new Uint8Array(file);
    const isPng = [137, 80, 78, 71].every((b, i) => bytes[i] === b);
    if (!isPng) return null;

    const view = new DataView(file);
    let offset = 8;
    const decoder = new TextDecoder();

    while (offset + 8 <= bytes.length) {
      const length = view.getUint32(offset);
      const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
      const dataStart = offset + 8;

      if (type === 'tEXt') {
        const chunk = bytes.subarray(dataStart, dataStart + length);
        const nul = chunk.indexOf(0);
        const key = decoder.decode(chunk.subarray(0, nul));
        if (key === 'workflow' || key === 'prompt') {
          try {
            return JSON.parse(decoder.decode(chunk.subarray(nul + 1)));
          } catch {
            return null;
          }
        }
      }
      if (type === 'IEND') break;
      offset = dataStart + length + 4; // + CRC
    }
    return null;
  }
}

function waitOpen(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.OPEN) return Promise.resolve();
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(), { once: true });
    socket.addEventListener('error', () => reject(new Error('websocket failed to open')), {
      once: true
    });
  });
}
