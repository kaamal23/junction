import { describe, expect, it } from 'vitest';
import { BackendRegistry } from '../lib/core/registry';
import { CapabilityRouter } from '../lib/core/router';
import { NO_CAPABILITIES, type Backend, type BackendCapabilities, type BackendConfig } from '../lib/core/types';

function fake(id: string, caps: Partial<BackendCapabilities>): Backend {
  return {
    id,
    kind: 'fake',
    capabilities: { ...NO_CAPABILITIES, ...caps },
    health: async () => true
  };
}

function config(id: string): BackendConfig {
  return { id, label: id, kind: 'fake', baseUrl: 'http://x', enabled: true };
}

async function setup(backends: Backend[]): Promise<CapabilityRouter> {
  const registry = new BackendRegistry();
  registry.registerAdapter('fake', (c) => backends.find((b) => b.id === c.id)!);
  for (const b of backends) await registry.connect(config(b.id));
  return new CapabilityRouter(registry);
}

describe('CapabilityRouter', () => {
  it('auto-resolves when exactly one backend is capable', async () => {
    const router = await setup([fake('a', { chat: true }), fake('b', { txt2img: true })]);
    expect(router.resolve('chat').id).toBe('a');
    expect(router.resolve('txt2img').id).toBe('b');
  });

  it('refuses to guess when several backends are capable', async () => {
    const router = await setup([fake('a', { chat: true }), fake('b', { chat: true })]);
    expect(() => router.resolve('chat')).toThrow(/Several backends/);
  });

  it('honors an explicit default', async () => {
    const router = await setup([fake('a', { chat: true }), fake('b', { chat: true })]);
    router.setDefault('chat', 'b');
    expect(router.resolve('chat').id).toBe('b');
  });

  it('rejects a backend that cannot do the thing', async () => {
    const router = await setup([fake('a', { chat: true })]);
    expect(() => router.resolve('txt2img', { backendId: 'a' })).toThrow(/not supported/);
  });

  it('errors clearly when nothing is connected', async () => {
    const router = await setup([]);
    expect(() => router.resolve('chat')).toThrow(/No connected backend/);
  });
});
