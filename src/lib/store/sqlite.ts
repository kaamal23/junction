import Database from '@tauri-apps/plugin-sql';
import type { BackendConfig, ContentPart, Message, Role } from '$lib/core/types';
import type { Conversation, Store } from './index';
import SCHEMA from './schema.sql?raw';

/** SQLite via tauri-plugin-sql. Schema lives in schema.sql, applied on init. */
export class SqliteStore implements Store {
  private db!: Database;

  async init(): Promise<void> {
    this.db = await Database.load('sqlite:junction.db');
    for (const stmt of SCHEMA.split(';')) {
      const sql = stmt.trim();
      if (sql) await this.db.execute(sql);
    }
  }

  async listConversations(): Promise<Conversation[]> {
    const rows = await this.db.select<
      Array<{
        id: string;
        title: string;
        created_at: number;
        updated_at: number;
        backend_id: string | null;
        model: string | null;
      }>
    >('SELECT * FROM conversations WHERE archived = 0 ORDER BY updated_at DESC');
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      backendId: r.backend_id ?? undefined,
      model: r.model ?? undefined
    }));
  }

  async createConversation(c: Conversation): Promise<void> {
    await this.db.execute(
      'INSERT INTO conversations (id, title, created_at, updated_at, backend_id, model) VALUES (?,?,?,?,?,?)',
      [c.id, c.title, c.createdAt, c.updatedAt, c.backendId ?? null, c.model ?? null]
    );
  }

  async renameConversation(id: string, title: string): Promise<void> {
    await this.db.execute('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', [
      title,
      Date.now(),
      id
    ]);
  }

  async deleteConversation(id: string): Promise<void> {
    await this.db.execute('DELETE FROM conversations WHERE id = ?', [id]);
  }

  async listMessages(conversationId: string): Promise<Message[]> {
    const rows = await this.db.select<
      Array<{
        id: string;
        role: string;
        content: string;
        created_at: number;
        backend_id: string | null;
        model: string | null;
      }>
    >('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC', [conversationId]);
    return rows.map((r) => ({
      id: r.id,
      role: r.role as Role,
      content: JSON.parse(r.content) as ContentPart[],
      createdAt: r.created_at,
      backendId: r.backend_id ?? undefined,
      model: r.model ?? undefined
    }));
  }

  async appendMessage(conversationId: string, m: Message): Promise<void> {
    await this.db.execute(
      'INSERT OR REPLACE INTO messages (id, conversation_id, role, content, created_at, backend_id, model) VALUES (?,?,?,?,?,?,?)',
      [
        m.id,
        conversationId,
        m.role,
        JSON.stringify(m.content),
        m.createdAt,
        m.backendId ?? null,
        m.model ?? null
      ]
    );
    await this.db.execute('UPDATE conversations SET updated_at = ? WHERE id = ?', [
      Date.now(),
      conversationId
    ]);
  }

  async listBackends(): Promise<BackendConfig[]> {
    const rows = await this.db.select<
      Array<{
        id: string;
        label: string;
        kind: string;
        base_url: string;
        default_model: string | null;
        headers: string | null;
        enabled: number;
      }>
    >('SELECT * FROM backends');
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      kind: r.kind,
      baseUrl: r.base_url,
      defaultModel: r.default_model ?? undefined,
      headers: r.headers ? (JSON.parse(r.headers) as Record<string, string>) : undefined,
      enabled: r.enabled === 1
    }));
  }

  async saveBackend(c: BackendConfig): Promise<void> {
    await this.db.execute(
      'INSERT OR REPLACE INTO backends (id, label, kind, base_url, default_model, headers, enabled) VALUES (?,?,?,?,?,?,?)',
      [
        c.id,
        c.label,
        c.kind,
        c.baseUrl,
        c.defaultModel ?? null,
        c.headers ? JSON.stringify(c.headers) : null,
        c.enabled ? 1 : 0
      ]
    );
  }

  async deleteBackend(id: string): Promise<void> {
    await this.db.execute('DELETE FROM backends WHERE id = ?', [id]);
  }

  async kvGet(key: string): Promise<unknown> {
    const rows = await this.db.select<Array<{ value: string }>>(
      'SELECT value FROM kv WHERE key = ?',
      [key]
    );
    const row = rows[0];
    return row ? JSON.parse(row.value) : undefined;
  }

  async kvSet(key: string, value: unknown): Promise<void> {
    await this.db.execute('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [
      key,
      JSON.stringify(value)
    ]);
  }
}
