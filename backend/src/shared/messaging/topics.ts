/**
 * Kafka topics. Partitions and retention are set in infra/kafka/create-topics.sh;
 * keep both lists in sync.
 */
export const TOPICS = {
  /** One message per ingest job, keyed by source (one consumer per source at a time). */
  ingestRequests: 'market-data.ingest-requests',
  /** Ingest jobs that failed every retry. */
  ingestRequestsDlq: 'market-data.ingest-requests.dlq',
  /** One event per series written, keyed by series id. */
  seriesUpdated: 'market-data.series-updated',
  /** One event per finished ingest run, keyed by run id. */
  ingestRuns: 'market-data.ingest-runs',
} as const;

export type Topic = (typeof TOPICS)[keyof typeof TOPICS];

/** Consumer groups. Every process with the same group shares the work of a topic. */
export const GROUPS = {
  ingestWorkers: 'converge.ingest-workers',
  metricsCache: 'converge.metrics-cache',
} as const;
