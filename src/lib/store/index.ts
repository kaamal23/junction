import type { BackendConfig, Message } from '$lib/core/types';

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  backendId?: string;
  model?: string;
}

/** One interface, two implementations: SQLite (native) and IndexedDB (PWA). */
export interface Store {
  init(): Promise<void>;
  listConversations(): Promise<Conversation[]>;
  createConversation(c: Conversation): Promise<void>;
  renameConversation(id: string, title: string): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  listMessages(conversationId: string): Promise<Message[]>;
  appendMessage(conversationId: string, m: Message): Promise<void>;
  listBackends(): Promise<BackendConfig[]>;
  saveBackend(c: BackendConfig): Promise<void>;
  deleteBackend(id: string): Promise<void>;
  kvGet(key: string): Promise<unknown>;
  kvSet(key: string, value: unknown): Promise<void>;
}

/**
 * Debounced writer.
 *
 * Streaming a response fires hundreds of state changes per turn. Persisting on
 * every one is what turns a chat client into a disk-thrashing background job,
 * so the final message is written once the stream settles.
 */
export class DebouncedWriter {
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private flush: () => Promise<void>,
    private waitMs = 750
  ) {}

  schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flushNow(), this.waitMs);
  }

  async flushNow(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.flush();
  }
}

export async function openStore(): Promise<Store> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (isTauri) {
    const { SqliteStore } = await import('./sqlite');
    const store = new SqliteStore();
    await store.init();
    return store;
  }
  const { MemoryStore } = await import('./memory');
  const store = new MemoryStore();
  await store.init();
  return store;
}
