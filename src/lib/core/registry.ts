import type { Backend, BackendConfig, Capability } from './types';
import { JunctionError } from './errors';

type AdapterFactory = (config: BackendConfig) => Promise<Backend> | Backend;

/**
 * Holds adapter factories and live backend instances.
 *
 * Factories are registered as lazy dynamic imports so the base bundle never
 * pays for adapters the user hasn't configured. Plugins register here too,
 * which is the whole point: a community backend is indistinguishable from a
 * first-party one at the router level.
 */
export class BackendRegistry {
  private factories = new Map<string, AdapterFactory>();
  private instances = new Map<string, Backend>();
  private configs = new Map<string, BackendConfig>();

  registerAdapter(kind: string, factory: AdapterFactory): void {
    if (this.factories.has(kind)) {
      throw new JunctionError(`Adapter kind '${kind}' already registered`, 'duplicate_adapter');
    }
    this.factories.set(kind, factory);
  }

  hasAdapter(kind: string): boolean {
    return this.factories.has(kind);
  }

  listAdapterKinds(): string[] {
    return [...this.factories.keys()].sort();
  }

  async connect(config: BackendConfig): Promise<Backend> {
    const factory = this.factories.get(config.kind);
    if (!factory) {
      throw new JunctionError(`No adapter registered for kind '${config.kind}'`, 'unknown_adapter');
    }
    const backend = await factory(config);
    this.instances.set(config.id, backend);
    this.configs.set(config.id, config);
    return backend;
  }

  disconnect(id: string): void {
    this.instances.delete(id);
    this.configs.delete(id);
  }

  get(id: string): Backend | undefined {
    return this.instances.get(id);
  }

  configOf(id: string): BackendConfig | undefined {
    return this.configs.get(id);
  }

  list(): Backend[] {
    return [...this.instances.values()];
  }

  /** Every connected, enabled backend that can do `cap`. */
  withCapability(cap: Capability): Backend[] {
    return this.list().filter(
      (b) => b.capabilities[cap] && (this.configs.get(b.id)?.enabled ?? true)
    );
  }
}
