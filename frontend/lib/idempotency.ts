'use client';

import { useRef } from 'react';

/**
 * Writes that are safe to retry. Each logical request carries an `Idempotency-Key`; the
 * server runs it once and answers repeats (a retry after a timeout, a double click) with
 * the first response. The key stays the same while the body is the same, and is dropped
 * once the request succeeds.
 */
const RETRIES = 2;

export function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function postIdempotent(url: string, body: unknown, key: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      // 409: the first attempt is still running; wait and ask again for its result.
      if ((res.status >= 500 || res.status === 409) && attempt < RETRIES) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= RETRIES) throw err;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
}

/** POST with one key per distinct body, reused until that body succeeds. */
export function useIdempotentPost() {
  const keys = useRef(new Map<string, string>());
  return async (url: string, body?: unknown): Promise<Response> => {
    const id = `${url}:${JSON.stringify(body ?? null)}`;
    const key = keys.current.get(id) ?? newIdempotencyKey();
    keys.current.set(id, key);
    const res = await postIdempotent(url, body, key);
    if (res.ok) keys.current.delete(id);
    return res;
  };
}
