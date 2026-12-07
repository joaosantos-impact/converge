import { Injectable, Logger } from '@nestjs/common';
import { DashboardsService } from './dashboards.service';
import { MetricsService } from './metrics.service';
import { DataVersion } from './ports/data-version';

export interface CompletedRun {
  runId: string;
  pointsWritten: number;
}

/**
 * After an ingest run that wrote data: bump the data version (invalidating
 * every cached metric in every process) and warm the cache, so the first
 * visitor does not pay for the computation.
 */
@Injectable()
export class MetricsCacheWarmer {
  private readonly log = new Logger(MetricsCacheWarmer.name);

  constructor(
    private readonly metrics: MetricsService,
    private readonly dashboards: DashboardsService,
    private readonly version: DataVersion,
  ) {}

  async onRunCompleted(run: CompletedRun): Promise<void> {
    if (run.pointsWritten === 0) return;
    const version = await this.version.bump();
    const started = Date.now();
    await this.dashboards.warm();
    const warmed = await this.metrics.warm();
    await this.metrics.previews();
    const seconds = Math.round((Date.now() - started) / 1000);
    this.log.log(`Run ${run.runId}: data version ${version}, warmed the dashboards and ${warmed} metrics in ${seconds}s`);
  }
}
