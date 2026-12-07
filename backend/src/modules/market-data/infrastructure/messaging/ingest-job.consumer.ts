import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { hasRole } from '../../../../shared/config/process-roles';
import { parseEvent } from '../../../../shared/messaging/events';
import { MESSAGE_BUS, MessageBus } from '../../../../shared/messaging/message-bus';
import { GROUPS, TOPICS } from '../../../../shared/messaging/topics';
import { IngestService } from '../../application/ingest.service';

/** Jobs of different sources processed in parallel by one worker process. */
const CONCURRENCY = Number(process.env.INGEST_WORKER_CONCURRENCY) || 6;

/** Consumes ingest job requests (in a process with the ingest-worker role). */
@Injectable()
export class IngestJobConsumer implements OnApplicationBootstrap {
  private readonly log = new Logger(IngestJobConsumer.name);

  constructor(
    private readonly ingest: IngestService,
    @Inject(MESSAGE_BUS) private readonly bus: MessageBus,
  ) {}

  async onApplicationBootstrap() {
    if (!hasRole('ingest-worker')) return;
    await this.bus.subscribe({
      topic: TOPICS.ingestRequests,
      groupId: GROUPS.ingestWorkers,
      concurrency: CONCURRENCY,
      maxRetries: 2,
      deadLetterTopic: TOPICS.ingestRequestsDlq,
      handler: async (raw) => this.ingest.processJob(parseEvent(raw, 'market-data.ingest-job-requested').payload),
      onGiveUp: async (raw, _meta, error) => {
        const request = safeRequest(raw);
        if (request) await this.ingest.failJob(request, error);
      },
    });
    this.log.log('Ingest worker started');
  }
}

function safeRequest(raw: unknown) {
  try {
    return parseEvent(raw, 'market-data.ingest-job-requested').payload;
  } catch {
    return null;
  }
}
