import type { BackendConfig, Message } from '$lib/core/types';
import type { Conversation, Store } from './index';

/**
 * In-memory store used by tests and as the PWA placeholder until the IndexedDB
 * implementation lands. Same interface, so nothing above it changes.
 */
export class MemoryStore implements Store {
  private conversations = new Map<string, Conversation>();
  private messages = new Map<string, Message[]>();
  private backends = new Map<string, BackendConfig>();
  private kv = new Map<string, unknown>();

  async init(): Promise<void> {}

  async listConversations(): Promise<Conversation[]> {
    return [...this.conversations.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async createConversation(c: Conversation): Promise<void> {
    this.conversations.set(c.id, c);
    this.messages.set(c.id, []);
  }

  async renameConversation(id: string, title: string): Promise<void> {
    const c = this.conversations.get(id);
    if (c) this.conversations.set(id, { ...c, title, updatedAt: Date.now() });
  }

  async deleteConversation(id: string): Promise<void> {
    this.conversations.delete(id);
    this.messages.delete(id);
  }

  async listMessages(conversationId: string): Promise<Message[]> {
    return [...(this.messages.get(conversationId) ?? [])];
  }

  async appendMessage(conversationId: string, m: Message): Promise<void> {
    const list = this.messages.get(conversationId) ?? [];
    const idx = list.findIndex((x) => x.id === m.id);
    idx === -1 ? list.push(m) : (list[idx] = m);
    this.messages.set(conversationId, list);
    const c = this.conversations.get(conversationId);
    if (c) this.conversations.set(conversationId, { ...c, updatedAt: Date.now() });
  }

  async listBackends(): Promise<BackendConfig[]> {
    return [...this.backends.values()];
  }

  async saveBackend(c: BackendConfig): Promise<void> {
    this.backends.set(c.id, c);
  }

  async deleteBackend(id: string): Promise<void> {
    this.backends.delete(id);
  }

  async kvGet(key: string): Promise<unknown> {
    return this.kv.get(key);
  }

  async kvSet(key: string, value: unknown): Promise<void> {
    this.kv.set(key, value);
  }
}
