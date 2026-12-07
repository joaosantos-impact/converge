import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { hasRole } from '../../../../shared/config/process-roles';
import { ingestEnabled, IngestService } from '../../application/ingest.service';

/**
 * Daily at 06:20 UTC: after US/EU data releases of the previous day and the
 * 00:00 UTC daily close of crypto sources. Only in a process with the
 * scheduler role and where ingestion is enabled, so a local server pointed at
 * a shared database never ingests by accident.
 */
@Injectable()
export class IngestScheduler {
  constructor(private readonly ingest: IngestService) {}

  @Cron('20 6 * * *', { timeZone: 'UTC' })
  async daily() {
    if (!hasRole('scheduler') || !ingestEnabled()) return;
    await this.ingest.requestRun({ trigger: 'cron' });
  }
}
