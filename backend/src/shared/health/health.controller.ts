import { Controller, Get, HttpStatus, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import type Redis from 'ioredis';
import { parseRoles } from '../config/process-roles';
import { MESSAGE_BUS, MessageBus } from '../messaging/message-bus';
import { PrismaService } from '../database/prisma.service';
import { REDIS } from '../redis/redis.module';

type Check = { ok: boolean; detail?: string };

async function check(fn: () => Promise<string | undefined>): Promise<Check> {
  try {
    return { ok: true, detail: await fn() };
  } catch (err) {
    return { ok: false, detail: (err as Error).message };
  }
}

/** Liveness (`/api/health`) and readiness with dependency checks (`/api/health/ready`). */
@SkipThrottle()
@Controller('api/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis | null,
    @Inject(MESSAGE_BUS) private readonly bus: MessageBus,
  ) {}

  @Get()
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const checks = {
      database: await check(async () => (await this.prisma.$queryRaw`SELECT 1`, undefined)),
      redis: this.redis ? await check(async () => this.redis!.ping()) : { ok: true, detail: 'not configured' },
      bus: await check(async () => {
        const h = await this.bus.health();
        if (!h.ok) throw new Error(h.detail ?? 'unavailable');
        return [h.adapter, h.detail].filter(Boolean).join(': ');
      }),
    };
    const ok = Object.values(checks).every((c) => c.ok);
    res.status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return { status: ok ? 'ready' : 'degraded', roles: [...parseRoles(process.env.PROCESS_ROLES)], checks };
  }
}
