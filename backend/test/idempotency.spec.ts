import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { firstValueFrom, of, throwError } from 'rxjs';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { MemoryIdempotencyStore } from '../src/shared/http/idempotency/idempotency-store';
import { IdempotencyInterceptor } from '../src/shared/http/idempotency/idempotency.interceptor';

function fakeContext(key: string | undefined, body: unknown) {
  const res = { statusCode: 201, headers: {} as Record<string, string>, status(c: number) { this.statusCode = c; }, setHeader(n: string, v: string) { this.headers[n] = v; } };
  const req = { headers: key ? { 'idempotency-key': key } : {}, method: 'POST', url: '/api/x', route: { path: '/api/x' }, user: { id: 'u1' }, body };
  const ctx = { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) } as unknown as ExecutionContext;
  return { ctx, res };
}

function counter(result: () => unknown) {
  let calls = 0;
  const handler: CallHandler = { handle: () => { calls++; return of(result()); } };
  return { handler, calls: () => calls };
}

describe('idempotency', () => {
  it('memory store: new, in progress, replay, mismatch, abandon', async () => {
    const s = new MemoryIdempotencyStore();
    assert.equal((await s.begin('k', 'a')).kind, 'new');
    assert.equal((await s.begin('k', 'a')).kind, 'in-progress');
    assert.equal((await s.begin('k', 'b')).kind, 'mismatch');
    await s.complete('k', 'a', { status: 201, body: { id: 1 } });
    assert.deepEqual(await s.begin('k', 'a'), { kind: 'replay', response: { status: 201, body: { id: 1 } } });
    await s.abandon('k');
    assert.equal((await s.begin('k', 'b')).kind, 'new');
  });

  it('memory store: pending records expire', async () => {
    let now = 0;
    const s = new MemoryIdempotencyStore(() => now);
    await s.begin('k', 'a');
    now = 61_000;
    assert.equal((await s.begin('k', 'a')).kind, 'new');
  });

  it('interceptor runs the handler once per key and replays the response', async () => {
    const icp = new IdempotencyInterceptor(null);
    const c = counter(() => ({ id: 'acc1' }));
    const first = fakeContext('key-12345678', { name: 'A' });
    assert.deepEqual(await firstValueFrom(icp.intercept(first.ctx, c.handler)), { id: 'acc1' });
    const again = fakeContext('key-12345678', { name: 'A' });
    assert.deepEqual(await firstValueFrom(icp.intercept(again.ctx, c.handler)), { id: 'acc1' });
    assert.equal(c.calls(), 1);
    assert.equal(again.res.headers['Idempotent-Replayed'], 'true');
    assert.equal(again.res.statusCode, 201);
    const other = fakeContext('key-12345678', { name: 'B' });
    await assert.rejects(firstValueFrom(icp.intercept(other.ctx, c.handler)), /outros dados/);
  });

  it('interceptor: no header passes through; a failure frees the key', async () => {
    const icp = new IdempotencyInterceptor(null);
    const c = counter(() => 1);
    await firstValueFrom(icp.intercept(fakeContext(undefined, {}).ctx, c.handler));
    await firstValueFrom(icp.intercept(fakeContext(undefined, {}).ctx, c.handler));
    assert.equal(c.calls(), 2);
    const failing: CallHandler = { handle: () => throwError(() => new Error('boom')) };
    await assert.rejects(firstValueFrom(icp.intercept(fakeContext('key-abcdefgh', {}).ctx, failing)), /boom/);
    assert.equal(await firstValueFrom(icp.intercept(fakeContext('key-abcdefgh', {}).ctx, c.handler)), 1);
    assert.throws(() => icp.intercept(fakeContext('bad key!', {}).ctx, c.handler), /Idempotency-Key/);
  });
});
