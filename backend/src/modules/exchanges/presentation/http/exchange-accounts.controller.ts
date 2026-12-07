import { BadRequestException, Body, Controller, Delete, Get, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser } from '../../../../shared/http/current-user.decorator';
import { IdempotencyInterceptor } from '../../../../shared/http/idempotency/idempotency.interceptor';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { ExchangeAccountsService } from '../../application/exchange-accounts.service';
import { EXCHANGE_IDS } from '../../domain/supported-exchanges';

const createSchema = z.object({
  name: z.string().min(1).max(100),
  exchange: z.enum(EXCHANGE_IDS),
  apiKey: z.string().min(1),
  apiSecret: z.string().min(1),
  apiPassphrase: z.string().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  apiKey: z.string().min(1).optional(),
  apiSecret: z.string().min(1).optional(),
  apiPassphrase: z.string().optional(),
  isActive: z.boolean().optional(),
});

type User = { id: string };
const WRITE_LIMIT = { default: { limit: 10, ttl: 300000 } };

@Controller('api/exchange-accounts')
@UseGuards(AuthGuard)
export class ExchangeAccountsController {
  constructor(private readonly accounts: ExchangeAccountsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.accounts.list(user.id);
  }

  @Get('details')
  details(@CurrentUser() user: User, @Query('id') id: string) {
    return this.accounts.details(user.id, requireId(id));
  }

  @Post()
  @Throttle(WRITE_LIMIT)
  @UseInterceptors(IdempotencyInterceptor)
  connect(@CurrentUser() user: User, @Body() body: unknown) {
    return this.accounts.connect(user.id, parse(createSchema, body));
  }

  @Patch()
  @Throttle(WRITE_LIMIT)
  update(@CurrentUser() user: User, @Query('id') id: string, @Body() body: unknown) {
    return this.accounts.update(user.id, requireId(id), parse(updateSchema, body));
  }

  @Delete()
  @Throttle(WRITE_LIMIT)
  remove(@CurrentUser() user: User, @Query('id') id: string) {
    return this.accounts.remove(user.id, requireId(id));
  }
}

function requireId(id: string | undefined): string {
  if (!id) throw new BadRequestException('ID da conta é obrigatório');
  return id;
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message || 'Dados inválidos');
  return parsed.data;
}
