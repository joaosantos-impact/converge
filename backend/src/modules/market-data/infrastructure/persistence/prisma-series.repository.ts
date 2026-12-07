import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { dayToYear, normalizePoints } from '../../domain/days';
import { joinChunks, mergeChunk, splitByYear } from '../../domain/chunks';
import { Point, SERIES_ID_RE, SeriesData, SeriesPoints, SourceId, StoredSeries } from '../../domain/series';
import { SeriesFilter, SeriesRepository } from '../../application/ports/series.repository';

const STORED_SERIES_FIELDS = {
  id: true, source: true, title: true, unit: true, frequency: true,
  firstDay: true, lastDay: true, points: true, lastIngestAt: true,
} as const;

@Injectable()
export class PrismaSeriesRepository extends SeriesRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  /**
   * Upsert the series metadata and merge its points into the year chunks.
   * Returns how many points were new or changed.
   */
  async write(source: SourceId, jobKey: string, data: SeriesData): Promise<number> {
    const { meta } = data;
    if (!SERIES_ID_RE.test(meta.id)) throw new Error(`Invalid series id: ${meta.id}`);
    await this.prisma.series.upsert({
      where: { id: meta.id },
      create: { id: meta.id, source, jobKey, title: meta.title, unit: meta.unit, frequency: meta.frequency },
      update: { source, jobKey, title: meta.title, unit: meta.unit ?? null, frequency: meta.frequency },
    });
    const written = await this.mergePoints(meta.id, normalizePoints(data.points));
    await this.refreshStats(meta.id);
    return written;
  }

  /** Merge points into their year chunks in one transaction. Returns how many changed. */
  private async mergePoints(seriesId: string, points: Point[]): Promise<number> {
    const years = splitByYear(points);
    if (years.size === 0) return 0;
    const existing = await this.prisma.seriesChunk.findMany({ where: { seriesId, year: { in: [...years.keys()] } } });
    const byYear = new Map(existing.map((c) => [c.year, c]));
    let written = 0;
    const writes = [];
    for (const [year, pts] of years) {
      const prev = byYear.get(year) ?? null;
      const merged = mergeChunk(prev, pts);
      if (!merged) continue;
      written += countChanged(prev, pts);
      writes.push(this.prisma.seriesChunk.upsert({
        where: { seriesId_year: { seriesId, year } },
        create: { seriesId, year, days: merged.days, values: merged.values },
        update: { days: merged.days, values: merged.values },
      }));
    }
    if (writes.length) await this.prisma.$transaction(writes);
    return written;
  }

  /** Recompute first/last day and point count from the chunks. */
  private async refreshStats(seriesId: string): Promise<void> {
    const [stats] = await this.prisma.$queryRaw<{ first: number | null; last: number | null; n: bigint | null }[]>`
      SELECT MIN("days"[1]) AS first, MAX("days"[cardinality("days")]) AS last, SUM(cardinality("days")) AS n
      FROM "SeriesChunk" WHERE "seriesId" = ${seriesId}`;
    await this.prisma.series.update({
      where: { id: seriesId },
      data: { firstDay: stats?.first ?? null, lastDay: stats?.last ?? null, points: Number(stats?.n ?? 0), lastIngestAt: new Date() },
    });
  }

  /**
   * Where an incremental fetch for this job must start: the smallest lastDay
   * among the job's *live* series. Series that stopped updating (delisted
   * coins, discontinued indicators) are ignored, otherwise one dead series
   * would make every run re-fetch from the day it died.
   */
  async jobLastDay(jobKey: string): Promise<number | undefined> {
    const rows = await this.prisma.series.findMany({ where: { jobKey }, select: { lastDay: true } });
    return incrementalStart(rows.map((r) => r.lastDay));
  }

  async list(filter: SeriesFilter = {}): Promise<StoredSeries[]> {
    return this.prisma.series.findMany({
      where: {
        ...(filter.source ? { source: filter.source } : {}),
        ...(filter.q
          ? { OR: [{ id: { contains: filter.q, mode: 'insensitive' } }, { title: { contains: filter.q, mode: 'insensitive' } }] }
          : {}),
      },
      select: STORED_SERIES_FIELDS,
      orderBy: { id: 'asc' },
    });
  }

  async get(id: string): Promise<StoredSeries | null> {
    return this.prisma.series.findUnique({
      where: { id },
      select: STORED_SERIES_FIELDS,
    });
  }

  /** Points as parallel arrays (day numbers, values), ascending. */
  async read(id: string, from?: number, to?: number): Promise<SeriesPoints> {
    const yearFilter: { gte?: number; lte?: number } = {};
    if (from !== undefined) yearFilter.gte = dayToYear(from);
    if (to !== undefined) yearFilter.lte = dayToYear(to);
    const chunks = await this.prisma.seriesChunk.findMany({
      where: { seriesId: id, ...(Object.keys(yearFilter).length ? { year: yearFilter } : {}) },
      select: { year: true, days: true, values: true },
    });
    return joinChunks(chunks, from, to);
  }
}

function countChanged(prev: { days: number[]; values: number[] } | null, pts: Point[]): number {
  if (!prev) return pts.length;
  const m = new Map<number, number>();
  prev.days.forEach((d, i) => m.set(d, prev.values[i]));
  return pts.filter(([d, v]) => m.get(d) !== v).length;
}

/** See PrismaSeriesRepository.jobLastDay. Undefined means "fetch full history". */
export function incrementalStart(lastDays: (number | null)[], staleAfterDays = 45): number | undefined {
  if (lastDays.length === 0 || lastDays.some((d) => d === null)) return undefined;
  const days = lastDays as number[];
  const newest = Math.max(...days);
  const live = days.filter((d) => d >= newest - staleAfterDays);
  return Math.min(...live);
}
