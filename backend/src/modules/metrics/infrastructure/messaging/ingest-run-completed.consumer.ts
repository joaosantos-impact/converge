import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { hasRole } from '../../../../shared/config/process-roles';
import { parseEvent } from '../../../../shared/messaging/events';
import { MESSAGE_BUS, MessageBus } from '../../../../shared/messaging/message-bus';
import { GROUPS, TOPICS } from '../../../../shared/messaging/topics';
import { MetricsCacheWarmer } from '../../application/metrics-cache.warmer';

/** Consumes finished ingest runs (in processes with the metrics-worker role; one of them handles each run). */
@Injectable()
export class IngestRunCompletedConsumer implements OnApplicationBootstrap {
  private readonly log = new Logger(IngestRunCompletedConsumer.name);

  constructor(
    private readonly warmer: MetricsCacheWarmer,
    @Inject(MESSAGE_BUS) private readonly bus: MessageBus,
  ) {}

  async onApplicationBootstrap() {
    if (!hasRole('metrics-worker')) return;
    await this.bus.subscribe({
      topic: TOPICS.ingestRuns,
      groupId: GROUPS.metricsCache,
      fromBeginning: false,
      maxRetries: 1,
      handler: async (raw) => this.warmer.onRunCompleted(parseEvent(raw, 'market-data.ingest-run-completed').payload),
    });
    this.log.log('Metrics cache consumer started');
  }
}
