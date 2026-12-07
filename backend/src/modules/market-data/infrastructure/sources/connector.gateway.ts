import { Injectable } from '@nestjs/common';
import { SourceGateway } from '../../application/ports/source-gateway';
import { todayDay } from '../../domain/days';
import type { IngestJob, SeriesData, SourceId } from '../../domain/series';
import { CONNECTORS } from './connector-registry';

/** SourceGateway over the HTTP connectors. */
@Injectable()
export class ConnectorGateway extends SourceGateway {
  requiredEnv(source: SourceId): string | undefined {
    return CONNECTORS[source].requiresEnv;
  }

  fetch(job: IngestJob, sinceDay?: number): Promise<SeriesData[]> {
    return CONNECTORS[job.source].fetch(job, { sinceDay, today: todayDay(), env: process.env });
  }
}
