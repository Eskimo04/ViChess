import { Platform } from 'react-native';

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export class TimeoutError extends Error {
  constructor() {
    super('The request timed out.');
    this.name = 'TimeoutError';
  }
}

export interface RequestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Aborts the request (the promise rejects with an AbortError). */
  signal?: AbortSignal;
  method?: string;
  body?: string;
}

// Browsers forbid setting User-Agent; native apps should identify themselves
// to public APIs. No personal data goes in here.
const BASE_HEADERS: Record<string, string> =
  Platform.OS === 'web' ? {} : { 'User-Agent': 'ViChess/1.0 (open-source chess app)' };

export async function request(url: string, options: RequestOptions = {}): Promise<Response> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 20_000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', onAbort);

  try {
    return await fetch(url, {
      method: options.method ?? 'GET',
      headers: { ...BASE_HEADERS, ...options.headers },
      body: options.body,
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) throw new TimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export async function getJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const res = await request(url, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  if (!res.ok) {
    throw new HttpError(`Request failed (${res.status})`, res.status);
  }
  return (await res.json()) as T;
}

export const isAbortError = (error: unknown): boolean =>
  error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
