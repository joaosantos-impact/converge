/**
 * Small fetch wrapper for public data APIs: timeout, retries with backoff on
 * 429/5xx/network errors, and a per-source minimum interval between requests.
 * The User-Agent is generic on purpose (no personal contact details); the
 * one exception is SEC EDGAR, which requires a contact (see edgar.connector.ts).
 */
const USER_AGENT = 'converge-market-data/1.0';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    body: string,
  ) {
    super(`HTTP ${status} for ${redact(url)}: ${body.slice(0, 200)}`);
  }
}

/** Hide API keys in URLs that end up in logs or IngestRun.errors. */
export function redact(url: string): string {
  return url.replace(/(api_key|apikey|key|token)=[^&]+/gi, '$1=***');
}

const lastRequestAt = new Map<string, number>();

async function throttle(bucket: string, minIntervalMs: number) {
  if (minIntervalMs <= 0) return;
  const last = lastRequestAt.get(bucket) ?? 0;
  const wait = last + minIntervalMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt.set(bucket, Date.now());
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export interface GetOptions {
  /** Throttle bucket (usually the source id). */
  bucket: string;
  minIntervalMs?: number;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
}

export async function getText(url: string, opts: GetOptions): Promise<string> {
  const retries = opts.retries ?? 3;
  let attempt = 0;
  for (;;) {
    await throttle(opts.bucket, opts.minIntervalMs ?? 0);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, text/csv, */*', ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });
      const body = await res.text();
      if (res.ok) return body;
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= retries) throw new HttpError(res.status, url, body);
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoff(attempt));
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (attempt >= retries) {
        throw new Error(`Request failed for ${redact(url)}: ${(err as Error).message}`);
      }
      await sleep(backoff(attempt));
    }
    attempt++;
  }
}

export async function getJson<T = any>(url: string, opts: GetOptions): Promise<T> {
  const text = await getText(url, opts);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Invalid JSON from ${redact(url)}: ${text.slice(0, 120)}`);
  }
}

function backoff(attempt: number) {
  return Math.min(30_000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 250);
}
