import { Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { invalid } from '../../../../shared/errors/application-error';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { DashboardsService } from '../../application/dashboards.service';
import { MetricsService } from '../../application/metrics.service';

const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const ASSET_RE = /^[a-z0-9_-]{1,20}$/;

/**
 * Computed market metrics. Each metric returns a declarative chart (domain/chart-spec.ts);
 * time-series x values are days since 1970-01-01 UTC.
 */
@Controller('api/metrics')
@UseGuards(AuthGuard)
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly dashboards: DashboardsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, max-age=300, stale-while-revalidate=86400')
  catalog() {
    return this.metrics.catalog();
  }

  @Get('previews')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  previews() {
    return this.metrics.previews();
  }

  @Get('fx/usd-per-eur')
  @Header('Cache-Control', 'private, max-age=3600, stale-while-revalidate=86400')
  usdPerEur() {
    return this.metrics.usdPerEur();
  }

  @Get('dashboards/crypto-risk')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  cryptoRisk() {
    return this.dashboards.cryptoRisk();
  }

  @Get('dashboards/crypto-risk/history')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  cryptoRiskHistory() {
    return this.dashboards.cryptoRiskHistory();
  }

  @Get('dashboards/recession-risk')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  recessionRisk() {
    return this.dashboards.recessionRisk();
  }

  @Get('dashboards/liquidity-risk')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  liquidityRisk() {
    return this.dashboards.liquidityRisk();
  }

  @Get(':slug')
  @Header('Cache-Control', 'private, max-age=600, stale-while-revalidate=86400')
  metric(@Param('slug') slug: string, @Query('asset') asset?: string) {
    if (!SLUG_RE.test(slug)) throw invalid('Métrica inválida.');
    if (asset !== undefined && !ASSET_RE.test(asset.toLowerCase())) throw invalid('Ativo inválido.');
    return this.metrics.metric(slug, asset);
  }
}
