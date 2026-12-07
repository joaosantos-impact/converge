import { randomUUID } from 'crypto';
import { z } from 'zod';

/**
 * Event contracts. Every message is an envelope { id, type, version,
 * occurredAt, payload }; consumers validate the payload against the schema
 * of its type and version, and reject (dead-letter) anything else. A breaking
 * change to a payload is a new version, never an edit of an old one.
 */

const IngestJobRequestedV1 = z.object({
  runId: z.string().min(1),
  jobKey: z.string().min(1),
  source: z.string().min(1),
  /** Ignore stored data and fetch the whole history. */
  full: z.boolean(),
});

const SeriesUpdatedV1 = z.object({
  runId: z.string().min(1),
  seriesId: z.string().min(1),
  source: z.string().min(1),
  jobKey: z.string().min(1),
  /** Points written or revised. */
  points: z.number().int().nonnegative(),
});

const IngestRunCompletedV1 = z.object({
  runId: z.string().min(1),
  status: z.enum(['ok', 'partial', 'failed']),
  jobsOk: z.number().int().nonnegative(),
  jobsFailed: z.number().int().nonnegative(),
  jobsSkipped: z.number().int().nonnegative(),
  seriesWritten: z.number().int().nonnegative(),
  pointsWritten: z.number().int().nonnegative(),
});

export const EVENT_SCHEMAS = {
  'market-data.ingest-job-requested': { 1: IngestJobRequestedV1 },
  'market-data.series-updated': { 1: SeriesUpdatedV1 },
  'market-data.ingest-run-completed': { 1: IngestRunCompletedV1 },
} as const;

export type EventType = keyof typeof EVENT_SCHEMAS;
type Latest<T extends EventType> = (typeof EVENT_SCHEMAS)[T][1];
export type EventPayload<T extends EventType> = z.infer<Latest<T>>;

export type IngestJobRequested = EventPayload<'market-data.ingest-job-requested'>;
export type SeriesUpdated = EventPayload<'market-data.series-updated'>;
export type IngestRunCompleted = EventPayload<'market-data.ingest-run-completed'>;

export interface EventEnvelope<T extends EventType = EventType> {
  id: string;
  type: T;
  version: number;
  occurredAt: string;
  payload: EventPayload<T>;
}

export function makeEvent<T extends EventType>(type: T, payload: EventPayload<T>): EventEnvelope<T> {
  return { id: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), payload };
}

const EnvelopeShape = z.object({
  id: z.string().min(1),
  type: z.string(),
  version: z.number().int().positive(),
  occurredAt: z.string(),
  payload: z.unknown(),
});

export class InvalidEventError extends Error {}

/** Parse and validate an envelope of the expected type; throws InvalidEventError otherwise. */
export function parseEvent<T extends EventType>(raw: unknown, expected: T): EventEnvelope<T> {
  const env = EnvelopeShape.safeParse(raw);
  if (!env.success) throw new InvalidEventError(`Not an event envelope: ${env.error.message}`);
  if (env.data.type !== expected) throw new InvalidEventError(`Expected ${expected}, got ${env.data.type}`);
  const schemas = EVENT_SCHEMAS[expected] as Record<number, z.ZodType>;
  const schema = schemas[env.data.version];
  if (!schema) throw new InvalidEventError(`Unsupported ${expected} version ${env.data.version}`);
  const payload = schema.safeParse(env.data.payload);
  if (!payload.success) throw new InvalidEventError(`Invalid ${expected} payload: ${payload.error.message}`);
  return { ...env.data, type: expected, payload: payload.data } as EventEnvelope<T>;
}
