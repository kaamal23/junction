/** Every adapter failure funnels through here so the UI has one thing to render. */

export class JunctionError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly backendId?: string,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = 'JunctionError';
  }
}

export class NotSupportedError extends JunctionError {
  constructor(what: string, backendId?: string) {
    super(`${what} is not supported by this backend`, 'not_supported', backendId);
    this.name = 'NotSupportedError';
  }
}

export class BackendUnreachableError extends JunctionError {
  constructor(url: string, backendId?: string, cause?: unknown) {
    super(`Could not reach ${url}`, 'unreachable', backendId, cause);
    this.name = 'BackendUnreachableError';
  }
}

export class AuthError extends JunctionError {
  constructor(backendId?: string) {
    super('Authentication failed. Check the API key for this backend.', 'auth', backendId);
    this.name = 'AuthError';
  }
}

export class RateLimitError extends JunctionError {
  constructor(readonly retryAfterMs?: number, backendId?: string) {
    super('Rate limited by the provider.', 'rate_limit', backendId);
    this.name = 'RateLimitError';
  }
}

/** Map an HTTP response into the right error type. */
export async function throwForStatus(res: Response, backendId?: string): Promise<never> {
  const body = await res.text().catch(() => '');
  if (res.status === 401 || res.status === 403) throw new AuthError(backendId);
  if (res.status === 429) {
    const retry = Number(res.headers.get('retry-after'));
    throw new RateLimitError(Number.isFinite(retry) ? retry * 1000 : undefined, backendId);
  }
  throw new JunctionError(
    `HTTP ${res.status} ${res.statusText}${body ? `: ${body.slice(0, 500)}` : ''}`,
    `http_${res.status}`,
    backendId
  );
}
