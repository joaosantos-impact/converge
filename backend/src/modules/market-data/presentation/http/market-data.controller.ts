import { BadRequestException, Controller, Get, Header, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../../auth/presentation/http/auth.guard';
import { dayToIso, isoToDay } from '../../domain/days';
import { IngestService } from '../../application/ingest.service';
import { SeriesRepository } from '../../application/ports/series.repository';
import { SERIES_ID_RE } from '../../domain/series';

/**
 * Read API for stored series. Points come back as parallel arrays:
 * `t` = days since 1970-01-01 UTC (multiply by 86 400 000 for a JS timestamp), `v` = values.
 */
@Controller('api/market-data')
@UseGuards(AuthGuard)
export class MarketDataController {
  constructor(
    private readonly series: SeriesRepository,
    private readonly ingest: IngestService,
  ) {}

  @Get('series')
  @Header('Cache-Control', 'private, max-age=300, stale-while-revalidate=3600')
  async list(@Query('source') source?: string, @Query('q') q?: string) {
    const rows = await this.series.list({ source, q: q?.slice(0, 100) });
    return rows.map(withIsoDates);
  }

  @Get('series/:id')
  @Header('Cache-Control', 'private, max-age=300, stale-while-revalidate=3600')
  async get(@Param('id') id: string, @Query('from') from?: string, @Query('to') to?: string) {
    if (!SERIES_ID_RE.test(id)) throw new BadRequestException('Invalid series id');
    const meta = await this.series.get(id);
    if (!meta) throw new NotFoundException('Series not found');
    const data = await this.series.read(id, parseDay(from), parseDay(to));
    return { ...withIsoDates(meta), ...data };
  }

  @Get('runs')
  async runs() {
    return this.ingest.recentRuns();
  }
}

function parseDay(s?: string): number | undefined {
  if (!s) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new BadRequestException('Dates must be YYYY-MM-DD');
  return isoToDay(s);
}

function withIsoDates<T extends { firstDay: number | null; lastDay: number | null }>(row: T) {
  return {
    ...row,
    firstDate: row.firstDay === null ? null : dayToIso(row.firstDay),
    lastDate: row.lastDay === null ? null : dayToIso(row.lastDay),
  };
}
