import { BackendRegistry } from '$lib/core/registry';
import { CapabilityRouter } from '$lib/core/router';
import { registerBuiltinAdapters } from '$lib/adapters';
import { scan } from '$lib/core/discovery';
import type { BackendConfig, Message, StreamEvent } from '$lib/core/types';
import { openStore, type Store } from '$lib/store';

/**
 * Single app store. Svelte 5 runes, but deliberately thin: all real logic
 * lives in core/ so it can be tested without a DOM.
 */
class AppState {
  registry = new BackendRegistry();
  router: CapabilityRouter;
  store: Store | null = null;

  backends = $state<BackendConfig[]>([]);
  messages = $state<Message[]>([]);
  streaming = $state(false);
  progress = $state<number | null>(null);
  error = $state<string | null>(null);
  conversationId = $state(crypto.randomUUID());

  private abort: AbortController | null = null;

  constructor() {
    registerBuiltinAdapters(this.registry);
    this.router = new CapabilityRouter(this.registry);
  }

  async init(): Promise<void> {
    this.store = await openStore();
    const saved = await this.store.listBackends();
    for (const config of saved) await this.addBackend(config);
    await this.store.createConversation({
      id: this.conversationId,
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
  }

  async addBackend(config: BackendConfig): Promise<void> {
    try {
      const backend = await this.registry.connect(config);
      this.backends = [...this.backends.filter((b) => b.id !== config.id), config];
      if (backend.capabilities.chat && !this.router.getDefault('chat')) {
        this.router.setDefault('chat', config.id);
      }
      if (backend.capabilities.txt2img && !this.router.getDefault('txt2img')) {
        this.router.setDefault('txt2img', config.id);
      }
      await this.store?.saveBackend(config);
    } catch (err) {
      this.error = (err as Error).message;
    }
  }

  async discover(): Promise<void> {
    for (const config of await scan()) {
      if (!this.backends.some((b) => b.id === config.id)) await this.addBackend(config);
    }
  }

  stop(): void {
    this.abort?.abort();
  }

  async send(text: string): Promise<void> {
    if (!text.trim() || this.streaming) return;
    this.error = null;

    const user: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: [{ type: 'text', text }],
      createdAt: Date.now()
    };
    const assistant: Message = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: [{ type: 'text', text: '' }],
      createdAt: Date.now()
    };

    this.messages = [...this.messages, user, assistant];
    await this.store?.appendMessage(this.conversationId, user);

    this.streaming = true;
    this.abort = new AbortController();

    try {
      const stream = this.router.chat({
        messages: this.messages.slice(0, -1),
        signal: this.abort.signal
      });
      // Stream is already coalesced by the router, so this reassignment runs
      // ~20x/sec rather than once per token.
      for await (const ev of stream) this.apply(assistant.id, ev);
    } catch (err) {
      this.error = (err as Error).message;
    } finally {
      this.streaming = false;
      this.progress = null;
      this.abort = null;
      const final = this.messages.find((m) => m.id === assistant.id);
      if (final) await this.store?.appendMessage(this.conversationId, final);
    }
  }

  private apply(messageId: string, ev: StreamEvent): void {
    if (ev.type === 'error') {
      this.error = ev.error.message;
      return;
    }
    if (ev.type === 'progress') {
      this.progress = ev.value;
      return;
    }
    if (ev.type !== 'delta' && ev.type !== 'image') return;

    this.messages = this.messages.map((m) => {
      if (m.id !== messageId) return m;
      if (ev.type === 'image') {
        return { ...m, content: [...m.content, { type: 'image', uri: ev.uri, mime: ev.mime }] };
      }
      const last = m.content[m.content.length - 1];
      if (last?.type === 'text') {
        return {
          ...m,
          content: [...m.content.slice(0, -1), { type: 'text', text: last.text + ev.text }]
        };
      }
      return { ...m, content: [...m.content, { type: 'text', text: ev.text }] };
    });
  }
}

export const app = new AppState();
