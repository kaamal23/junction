/** Structured-clone RPC shared by the host and the plugin worker. */

export interface RpcRequest {
  kind: 'req';
  id: number;
  method: string;
  args: unknown[];
}

export interface RpcResponse {
  kind: 'res';
  id: number;
  ok: boolean;
  value?: unknown;
  error?: string;
}

export interface RpcEvent {
  kind: 'evt';
  name: string;
  payload: unknown;
}

export type RpcMessage = RpcRequest | RpcResponse | RpcEvent;

export function isRpcMessage(v: unknown): v is RpcMessage {
  return typeof v === 'object' && v !== null && 'kind' in v;
}
