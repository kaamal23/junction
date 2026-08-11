import type {
  BackendCapabilities,
  BackendConfig,
  ImageBackend,
  ImageRequest,
  ModelInfo,
  StreamEvent
} from '$lib/core/types';
import { NO_CAPABILITIES } from '$lib/core/types';
import { getJson, joinUrl, postJson, request } from '$lib/core/http';

/**
 * Automatic1111's REST API, which Forge and Forge Neo implement unchanged.
 * A1111 itself is legacy as of 2026; this adapter exists mostly because Forge
 * inherited its API surface and a lot of people still run it.
 *
 * No websocket here, so progress is polled from /sdapi/v1/progress while the
 * generate call is in flight.
 */
export class A1111ImageBackend implements ImageBackend {
  readonly id: string;
  readonly kind = 'a1111';
  capabilities: BackendCapabilities = {
    ...NO_CAPABILITIES,
    txt2img: true,
    img2img: true,
    inpaint: true,
    streaming: true
  };

  constructor(private config: BackendConfig) {
    this.id = config.id;
  }

  private url(path: string): string {
    return joinUrl(this.config.baseUrl, path);
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await request(this.url('/sdapi/v1/options'), { timeoutMs: 4000, signal, backendId: this.id });
      return true;
    } catch {
      return false;
    }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const models = await getJson<Array<{ title: string; model_name: string }>>(
      this.url('/sdapi/v1/sd-models'),
      { signal, backendId: this.id, timeoutMs: 20_000 }
    );
    return models.map((m) => ({ id: m.model_name, label: m.title }));
  }

  async *generate(req: ImageRequest): AsyncIterable<StreamEvent> {
    const isImg2Img = Boolean(req.initImage);
    const endpoint = isImg2Img ? '/sdapi/v1/img2img' : '/sdapi/v1/txt2img';

    const body: Record<string, unknown> = {
      prompt: req.prompt,
      negative_prompt: req.negativePrompt ?? '',
      width: req.width ?? 1024,
      height: req.height ?? 1024,
      steps: req.steps ?? 20,
      cfg_scale: req.cfgScale ?? 7,
      sampler_name: req.sampler ?? 'Euler a',
      seed: req.seed ?? -1,
      ...(isImg2Img ? { init_images: [stripDataUrl(req.initImage!)] } : {}),
      ...(req.mask ? { mask: stripDataUrl(req.mask) } : {}),
      ...req.extra
    };

    const done = { value: false };
    const generation = postJson<{ images: string[] }>(this.url(endpoint), body, {
      signal: req.signal,
      backendId: this.id,
      timeoutMs: this.config.timeoutMs ?? 600_000
    }).finally(() => {
      done.value = true;
    });

    for await (const ev of this.pollProgress(done, req.signal)) yield ev;

    const out = await generation;
    for (const b64 of out.images) {
      yield { type: 'image', uri: `data:image/png;base64,${b64}`, mime: 'image/png' };
    }
    yield { type: 'done' };
  }

  private async *pollProgress(
    done: { value: boolean },
    signal?: AbortSignal
  ): AsyncGenerator<StreamEvent> {
    while (!done.value && !signal?.aborted) {
      await sleep(500);
      if (done.value) break;
      try {
        const p = await getJson<{ progress: number; state?: { job?: string } }>(
          this.url('/sdapi/v1/progress?skip_current_image=true'),
          { timeoutMs: 4000, backendId: this.id }
        );
        if (p.progress > 0) yield { type: 'progress', value: p.progress, label: p.state?.job };
      } catch {
        /* progress is best-effort, never fail the generation over it */
      }
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function stripDataUrl(uri: string): string {
  const comma = uri.indexOf(',');
  return uri.startsWith('data:') && comma !== -1 ? uri.slice(comma + 1) : uri;
}
