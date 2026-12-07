import { All, Controller, Logger, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { BetterAuthService } from '../../infrastructure/better-auth/better-auth.service';

/** Forwards every /api/auth/* request to Better Auth. Registered last so specific routes win. */
@Controller('api/auth')
export class BetterAuthController {
  private readonly log = new Logger(BetterAuthController.name);

  constructor(private readonly auth: BetterAuthService) {}

  @All('*path')
  async handle(@Req() req: Request, @Res() res: Response) {
    try {
      return await this.auth.handle(req, res);
    } catch (err) {
      this.log.error(`Auth error on ${req.method} ${req.url}:`, err);
      if (!res.headersSent) res.status(500).json({ error: 'Auth failed', message: (err as Error)?.message });
    }
  }
}
