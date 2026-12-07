import { Injectable } from '@nestjs/common';
import type { IngestJob } from '../domain/series';
import { SeriesRepository } from './ports/series.repository';
import { SourceGateway } from './ports/source-gateway';

export interface JobOutcome {
  series: { id: string; points: number }[];
  points: number;
}

/** Fetches one job from its source and stores what came back. */
@Injectable()
export class IngestJobRunner {
  constructor(
    private readonly series: SeriesRepository,
    private readonly sources: SourceGateway,
  ) {}

  /** The env variable the job's source needs and is missing, if any. */
  missingEnv(job: IngestJob, env = process.env): string | null {
    const required = this.sources.requiredEnv(job.source);
    return required && !env[required] ? required : null;
  }

  async run(job: IngestJob, full: boolean): Promise<JobOutcome> {
    const sinceDay = full ? undefined : await this.incrementalStart(job);
    const fetched = await this.sources.fetch(job, sinceDay);
    const outcome: JobOutcome = { series: [], points: 0 };
    for (const data of fetched) {
      if (data.points.length === 0) continue;
      const points = await this.series.write(job.source, job.key, data);
      outcome.series.push({ id: data.meta.id, points });
      outcome.points += points;
    }
    return outcome;
  }

  /** Re-fetch the last `refetchDays` (sources revise recent values). */
  private async incrementalStart(job: IngestJob): Promise<number | undefined> {
    const last = await this.series.jobLastDay(job.key);
    return last === undefined ? undefined : last - (job.refetchDays ?? 7);
  }
}
