import { BadRequestException, CallHandler, ConflictException, ExecutionContext, Inject, Injectable, NestInterceptor, UnprocessableEntityException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type Redis from 'ioredis';
import { catchError, from, mergeMap, Observable, of, throwError } from 'rxjs';
import { REDIS } from '../../redis/redis.module';
import { BeginResult, IdempotencyStore, MemoryIdempotencyStore, RedisIdempotencyStore } from './idempotency-store';

const KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

interface HttpRequest {
  headers: Record<string, string | string[] | undefined>;
  method: string;
  url: string;
  route?: { path?: string };
  user?: { id?: string };
  body?: unknown;
}

interface HttpResponse {
  statusCode: number;
  status(code: number): unknown;
  setHeader(name: string, value: string): unknown;
}

/**
 * Honours an `Idempotency-Key` header on writes: the same key (per user and route) with
 * the same body runs the handler once; repeats get the first response back, marked with
 * `Idempotent-Replayed: true`. Requests without the header are untouched.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly store: IdempotencyStore;

  constructor(@Inject(REDIS) redis: Redis | null) {
    this.store = redis ? new RedisIdempotencyStore(redis) : new MemoryIdempotencyStore();
  }

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<HttpRequest>();
    const header = req.headers['idempotency-key'];
    if (header === undefined) return next.handle();
    if (typeof header !== 'string' || !KEY_RE.test(header)) throw new BadRequestException('Idempotency-Key inválida');
    const key = `idem:${req.user?.id ?? 'anon'}:${req.method}:${req.route?.path ?? req.url}:${header}`;
    const fingerprint = createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');
    const res = ctx.switchToHttp().getResponse<HttpResponse>();
    return from(this.store.begin(key, fingerprint)).pipe(mergeMap((begin) => this.handle(begin, { key, fingerprint, res, next })));
  }

  private handle(begin: BeginResult, c: { key: string; fingerprint: string; res: HttpResponse; next: CallHandler }): Observable<unknown> {
    if (begin.kind === 'in-progress') throw new ConflictException('Este pedido ainda está a ser processado');
    if (begin.kind === 'mismatch') throw new UnprocessableEntityException('Esta Idempotency-Key já foi usada com outros dados');
    if (begin.kind === 'replay') {
      c.res.status(begin.response.status);
      c.res.setHeader('Idempotent-Replayed', 'true');
      return of(begin.response.body);
    }
    return c.next.handle().pipe(
      mergeMap(async (body) => {
        await this.store.complete(c.key, c.fingerprint, { status: c.res.statusCode, body });
        return body;
      }),
      catchError((err) => from(this.store.abandon(c.key)).pipe(mergeMap(() => throwError(() => err)))),
    );
  }
}
