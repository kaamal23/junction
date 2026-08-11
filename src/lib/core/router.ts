import type {
  Backend,
  Capability,
  ChatRequest,
  ImageBackend,
  ImageRequest,
  ModelInfo,
  StreamEvent,
  TextBackend
} from './types';
import { isImageBackend, isTextBackend } from './types';
import { BackendRegistry } from './registry';
import { JunctionError, NotSupportedError } from './errors';
import { coalesce } from './stream';

export interface RouteOptions {
  /** Explicit backend id. Falls back to the per-capability default. */
  backendId?: string;
  /** Disable frame batching. Only do this in tests. */
  raw?: boolean;
}

/**
 * The only thing UI code is allowed to talk to.
 *
 * Resolution order: explicit id -> per-capability default -> the single
 * available backend for that capability -> error. Never silently pick one of
 * several; ambiguity is a bug the user should see, not a coin flip.
 */
export class CapabilityRouter {
  private defaults = new Map<Capability, string>();

  constructor(readonly registry: BackendRegistry) {}

  setDefault(cap: Capability, backendId: string): void {
    this.defaults.set(cap, backendId);
  }

  getDefault(cap: Capability): string | undefined {
    return this.defaults.get(cap);
  }

  resolve(cap: Capability, opts: RouteOptions = {}): Backend {
    if (opts.backendId) {
      const b = this.registry.get(opts.backendId);
      if (!b) throw new JunctionError(`Backend '${opts.backendId}' is not connected`, 'no_backend');
      if (!b.capabilities[cap]) throw new NotSupportedError(cap, b.id);
      return b;
    }

    const preferred = this.defaults.get(cap);
    if (preferred) {
      const b = this.registry.get(preferred);
      if (b?.capabilities[cap]) return b;
    }

    const candidates = this.registry.withCapability(cap);
    const only = candidates[0];
    if (candidates.length === 1 && only) return only;
    if (candidates.length === 0) {
      throw new JunctionError(`No connected backend can do '${cap}'`, 'no_capable_backend');
    }
    throw new JunctionError(
      `Several backends can do '${cap}'. Pick one or set a default.`,
      'ambiguous_backend'
    );
  }

  chat(req: ChatRequest, opts: RouteOptions = {}): AsyncIterable<StreamEvent> {
    const backend = this.resolve('chat', opts);
    if (!isTextBackend(backend)) throw new NotSupportedError('chat', backend.id);
    const stream = (backend as TextBackend).chat(req);
    return opts.raw ? stream : coalesce(stream);
  }

  generateImage(req: ImageRequest, opts: RouteOptions = {}): AsyncIterable<StreamEvent> {
    const backend = this.resolve('txt2img', opts);
    if (!isImageBackend(backend)) throw new NotSupportedError('txt2img', backend.id);
    return (backend as ImageBackend).generate(req);
  }

  async listModels(cap: Capability = 'chat', opts: RouteOptions = {}): Promise<ModelInfo[]> {
    const backend = this.resolve(cap, opts) as TextBackend | ImageBackend;
    return backend.listModels();
  }

  async embed(input: string[], opts: RouteOptions = {}): Promise<number[][]> {
    const backend = this.resolve('embeddings', opts);
    return (backend as TextBackend).embed(input);
  }

  /** Health-check everything at once for the backend manager UI. */
  async healthAll(): Promise<Record<string, boolean>> {
    const entries = await Promise.all(
      this.registry.list().map(async (b) => [b.id, await b.health()] as const)
    );
    return Object.fromEntries(entries);
  }
}
