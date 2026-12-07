import { Injectable, Logger } from '@nestjs/common';
import { invalid, notFound } from '../../../shared/errors/application-error';
import { assetGroup, assetLabel, assetsFor } from '../domain/asset-scope';
import { compactChart, isEmptyOutput, roundSig } from '../domain/chart-compaction';
import type { MetricOutput, MetricResult } from '../domain/chart-spec';
import { METRICS, METRICS_BY_SLUG } from '../domain/definitions';
import { USD_PER_EUR_SERIES, weeklyRates } from '../domain/fx';
import type { TS } from '../domain/math/time-series';
import { metricPreview, type MetricPreview } from '../domain/metric-preview';
import type { MetricDef } from '../domain/definitions/types';
import { MetricContextFactory } from './metric-context.factory';
import { ResultCache } from './ports/result-cache';

const SLOW_METRIC_MS = 2000;
const NO_DATA_NOTE = 'Ainda não há dados para esta métrica.';

const resultKey = (slug: string, asset: string | null) => `metric:${slug}:${asset ?? '-'}`;

/** Metric use cases: the catalog, one metric, and warming every metric's default view. */
@Injectable()
export class MetricsService {
  private readonly log = new Logger(MetricsService.name);

  constructor(
    private readonly contexts: MetricContextFactory,
    private readonly cache: ResultCache,
  ) {}

  catalog() {
    return METRICS.map(({ slug, title, category, subcategory, description, assets }) => ({
      slug, title, category, subcategory, description, assets: assetsFor(assets),
    }));
  }

  async metric(slug: string, assetParam?: string): Promise<MetricResult> {
    const def = METRICS_BY_SLUG.get(slug);
    if (!def) throw notFound('Métrica não encontrada.');
    const asset = resolveAsset(def, assetParam);
    return this.cache.get(resultKey(slug, asset), () => this.compute(def, asset));
  }

  /** Dollars per euro over time, so the app can show dollar values in euros at each date's rate. */
  usdPerEur(): Promise<TS> {
    return this.cache.get('fx:usd-per-eur', async () => weeklyRates(await (await this.contexts.forAsset('')).series(USD_PER_EUR_SERIES)));
  }

  /** A small preview of every metric's default view (index page thumbnails). */
  previews(): Promise<MetricPreview[]> {
    return this.cache.get('metric-previews', async () => {
      const out: MetricPreview[] = [];
      for (const def of METRICS) out.push(await this.previewOf(def));
      return out;
    });
  }

  private async previewOf(def: MetricDef): Promise<MetricPreview> {
    try {
      return metricPreview(await this.metric(def.slug));
    } catch (err) {
      this.log.warn(`preview ${def.slug}: ${(err as Error).message}`);
      return { slug: def.slug, shape: 'none', values: [], headline: null, asOf: null };
    }
  }

  /** Pre-compute every metric's default view. Returns how many succeeded. */
  async warm(): Promise<number> {
    let warmed = 0;
    for (const def of METRICS) {
      if (await this.warmDefault(def)) warmed++;
    }
    return warmed;
  }

  private async warmDefault(def: MetricDef): Promise<boolean> {
    const asset = assetsFor(def.assets)[0] ?? null;
    try {
      await this.cache.refresh(resultKey(def.slug, asset), () => this.compute(def, asset));
      return true;
    } catch (err) {
      this.log.warn(`warm ${def.slug}: ${(err as Error).message}`);
      return false;
    }
  }

  private async compute(def: MetricDef, asset: string | null): Promise<MetricResult> {
    const started = Date.now();
    const out = await def.compute(await this.contexts.forAsset(asset ?? 'btc'));
    const ms = Date.now() - started;
    if (ms > SLOW_METRIC_MS) this.log.warn(`${def.slug} (${asset ?? '-'}) took ${ms} ms`);
    return toResult(def, asset, out);
  }
}

function resolveAsset(def: MetricDef, assetParam?: string): string | null {
  const allowed = assetsFor(def.assets);
  if (allowed.length === 0) return null;
  const asset = (assetParam ?? allowed[0]).toLowerCase();
  if (!allowed.includes(asset)) throw invalid(`Ativo não disponível para esta métrica: ${asset}`);
  return asset;
}

function toResult(def: MetricDef, asset: string | null, out: MetricOutput): MetricResult {
  const notes = out.notes?.length || !isEmptyOutput(out) ? (out.notes ?? []) : [NO_DATA_NOTE];
  const asOf = compactChart(out.chart);
  return {
    ...out,
    notes,
    stats: out.stats?.map((s) => ({ ...s, value: s.value === null ? null : roundSig(s.value) })),
    slug: def.slug,
    title: def.title,
    category: def.category,
    subcategory: def.subcategory,
    description: def.description,
    asset,
    assets: assetsFor(def.assets).map((id) => ({ id, label: assetLabel(id), group: assetGroup(id) })),
    asOf,
  };
}
