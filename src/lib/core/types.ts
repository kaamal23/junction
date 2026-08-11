/**
 * Junction core vocabulary.
 *
 * This file has no DOM and no provider knowledge. Everything else in the app
 * agrees on these shapes so that swapping llama.cpp for Anthropic is a config
 * change, not a code change.
 */

export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface TextPart {
  type: 'text';
  text: string;
}

export interface ImagePart {
  type: 'image';
  /** Local file reference or data URL. Never a base64 blob in the DB. */
  uri: string;
  mime: string;
  width?: number;
  height?: number;
}

export type ContentPart = TextPart | ImagePart;

export interface Message {
  id: string;
  role: Role;
  content: ContentPart[];
  createdAt: number;
  /** Which backend produced this, for provenance in mixed threads. */
  backendId?: string;
  model?: string;
}

export interface GenerationParams {
  model?: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  maxTokens?: number;
  stop?: string[];
  seed?: number;
  /** Passed through untouched for engine-specific knobs. */
  extra?: Record<string, unknown>;
}

export interface ModelInfo {
  id: string;
  label?: string;
  contextLength?: number;
  /** Free-form, engine reported. */
  meta?: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Streaming                                                           */
/* ------------------------------------------------------------------ */

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'image'; uri: string; mime: string }
  | { type: 'progress'; value: number; label?: string }
  | { type: 'usage'; promptTokens?: number; completionTokens?: number }
  | { type: 'error'; error: Error }
  | { type: 'done'; finishReason?: string };

/* ------------------------------------------------------------------ */
/* Capabilities                                                        */
/* ------------------------------------------------------------------ */

export interface BackendCapabilities {
  chat: boolean;
  streaming: boolean;
  embeddings: boolean;
  tokenize: boolean;
  vision: boolean;
  tools: boolean;
  txt2img: boolean;
  img2img: boolean;
  inpaint: boolean;
  video: boolean;
  /** Can accept and return a raw engine workflow graph (ComfyUI). */
  workflows: boolean;
}

export const NO_CAPABILITIES: BackendCapabilities = {
  chat: false,
  streaming: false,
  embeddings: false,
  tokenize: false,
  vision: false,
  tools: false,
  txt2img: false,
  img2img: false,
  inpaint: false,
  video: false,
  workflows: false
};

export type Capability = keyof BackendCapabilities;

export interface BackendConfig {
  id: string;
  label: string;
  /** Adapter key, e.g. 'ollama' | 'comfyui' | 'openai-compatible'. */
  kind: string;
  baseUrl: string;
  /** Resolved at call time from the OS keychain. Never persisted here. */
  apiKey?: string;
  defaultModel?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  enabled: boolean;
}

export interface Backend {
  readonly id: string;
  readonly kind: string;
  readonly capabilities: BackendCapabilities;
  /** Cheap liveness probe. Must not throw; returns false instead. */
  health(signal?: AbortSignal): Promise<boolean>;
}

export interface ChatRequest {
  messages: Message[];
  params?: GenerationParams;
  signal?: AbortSignal;
}

export interface TextBackend extends Backend {
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  chat(req: ChatRequest): AsyncIterable<StreamEvent>;
  tokenize(text: string, signal?: AbortSignal): Promise<number[]>;
  embed(input: string[], signal?: AbortSignal): Promise<number[][]>;
}

export interface ImageRequest {
  prompt: string;
  negativePrompt?: string;
  model?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfgScale?: number;
  sampler?: string;
  seed?: number;
  /** For img2img / inpaint. */
  initImage?: string;
  mask?: string;
  extra?: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface ImageBackend extends Backend {
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  generate(req: ImageRequest): AsyncIterable<StreamEvent>;
}

/** ComfyUI-shaped superset: the graph is the portable artifact. */
export interface WorkflowBackend extends ImageBackend {
  runWorkflow(graph: unknown, signal?: AbortSignal): AsyncIterable<StreamEvent>;
  /** Best-effort extraction of the embedded graph from a generated PNG. */
  extractWorkflow(file: ArrayBuffer): Promise<unknown | null>;
}

export function isTextBackend(b: Backend): b is TextBackend {
  return b.capabilities.chat;
}

export function isImageBackend(b: Backend): b is ImageBackend {
  return b.capabilities.txt2img || b.capabilities.img2img;
}

export function isWorkflowBackend(b: Backend): b is WorkflowBackend {
  return b.capabilities.workflows;
}
