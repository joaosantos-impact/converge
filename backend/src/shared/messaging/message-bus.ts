import type { EventEnvelope } from './events';
import type { Topic } from './topics';

/**
 * The messaging port. Application code publishes and subscribes through this
 * interface only; the adapter (Kafka, or in-process when Kafka is not
 * configured) is chosen once at startup in MessagingModule.
 *
 * Delivery is at-least-once: a handler may see the same message twice (after
 * a crash or a rebalance), so handlers must be idempotent. Messages with the
 * same key are delivered in order, one at a time.
 */
export interface OutgoingMessage {
  key: string;
  value: EventEnvelope;
}

export interface DeliveryMeta {
  topic: string;
  key: string;
  partition: number;
  offset: string;
}

export interface Subscription {
  topic: Topic;
  /** Processes sharing a group split the topic's partitions between them. */
  groupId: string;
  /** Throw to retry; after `maxRetries` the message goes to `deadLetterTopic` (if any) and is skipped. */
  handler: (raw: unknown, meta: DeliveryMeta) => Promise<void>;
  /** Partitions processed in parallel by this process. Default 1. */
  concurrency?: number;
  /** Retries after the first attempt, with exponential backoff. Default 3. */
  maxRetries?: number;
  deadLetterTopic?: Topic;
  /** Called once a message is given up on (after it is dead-lettered). */
  onGiveUp?: (raw: unknown, meta: DeliveryMeta, error: Error) => Promise<void>;
  /** Start from the oldest retained message when the group is new (work queues). Default true. */
  fromBeginning?: boolean;
}

export interface BusHealth {
  ok: boolean;
  adapter: 'kafka' | 'memory';
  detail?: string;
}

export interface MessageBus {
  readonly adapter: 'kafka' | 'memory';
  publish(topic: Topic, messages: OutgoingMessage[]): Promise<void>;
  subscribe(sub: Subscription): Promise<void>;
  health(): Promise<BusHealth>;
  close(): Promise<void>;
}

export const MESSAGE_BUS = Symbol('MESSAGE_BUS');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Run a handler with retries and exponential backoff; on the final failure,
 * dead-letter the message and call onGiveUp. Never throws, so one poison
 * message cannot block its partition. Shared by both adapters.
 */
export async function deliverWithRetry(
  sub: Subscription,
  raw: unknown,
  meta: DeliveryMeta,
  deadLetter: (topic: Topic, message: OutgoingMessage, error: Error) => Promise<void>,
  log: (msg: string) => void,
  baseDelayMs = 500,
): Promise<'ok' | 'dead-lettered'> {
  const max = sub.maxRetries ?? 3;
  for (let attempt = 0; ; attempt++) {
    try {
      await sub.handler(raw, meta);
      return 'ok';
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      if (isRetryable(error) && attempt < max) {
        await sleep(baseDelayMs * 2 ** attempt);
        continue;
      }
      log(`${meta.topic}[${meta.partition}]@${meta.offset} key=${meta.key} gave up after ${attempt + 1} attempt(s): ${error.message}`);
      await giveUp(sub, raw, meta, error, deadLetter, log);
      return 'dead-lettered';
    }
  }
}

/** Invalid events never succeed on retry. */
function isRetryable(error: Error): boolean {
  return error.name !== 'InvalidEventError' && error.constructor?.name !== 'InvalidEventError';
}

async function giveUp(
  sub: Subscription,
  raw: unknown,
  meta: DeliveryMeta,
  error: Error,
  deadLetter: (topic: Topic, message: OutgoingMessage, error: Error) => Promise<void>,
  log: (msg: string) => void,
) {
  if (sub.deadLetterTopic) await deadLetter(sub.deadLetterTopic, { key: meta.key, value: raw as OutgoingMessage['value'] }, error);
  if (sub.onGiveUp) await sub.onGiveUp(raw, meta, error).catch((x) => log(`onGiveUp failed: ${(x as Error).message}`));
}
