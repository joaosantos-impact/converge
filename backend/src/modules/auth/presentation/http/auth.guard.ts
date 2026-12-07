import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { SessionReader } from '../../application/ports/session-reader';

/** Requires a signed-in user; puts it on `request.user` (and the session on `request.session`). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionReader) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: unknown; session?: unknown }>();
    const session = await this.sessions.read(toWebHeaders(request.headers));
    if (!session?.user) throw new UnauthorizedException('Não autenticado');
    request.user = session.user;
    request.session = session.session;
    return true;
  }
}

function toWebHeaders(incoming: Request['headers']): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming)) {
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
    else if (value) headers.set(key, value);
  }
  return headers;
}
