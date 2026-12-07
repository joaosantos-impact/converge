import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import { IncomingMessage, ServerResponse } from 'http';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { SessionReader, UserSession } from '../../application/ports/session-reader';
import { authBaseUrl, createBetterAuth } from './better-auth.config';

/** Better Auth: reads sessions for the guard and serves /api/auth/*. */
@Injectable()
export class BetterAuthService extends SessionReader implements OnModuleInit {
  private readonly log = new Logger(BetterAuthService.name);
  private auth!: ReturnType<typeof createBetterAuth>;
  private handler!: ReturnType<typeof toNodeHandler>;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  onModuleInit() {
    const baseUrl = authBaseUrl();
    if (!baseUrl) this.log.warn('BETTER_AUTH_URL and FRONTEND_URL are unset; auth will fail');
    this.log.log(`Better Auth baseURL: ${baseUrl || '(unset)'}`);
    this.auth = createBetterAuth(this.prisma);
    this.handler = toNodeHandler(this.auth);
    this.log.log('Better Auth initialized');
  }

  async read(headers: Headers): Promise<UserSession | null> {
    return (await this.auth.api.getSession({ headers })) as UserSession | null;
  }

  handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    return this.handler(req, res);
  }
}
