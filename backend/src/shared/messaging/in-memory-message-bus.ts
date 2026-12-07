import { Logger } from '@nestjs/common';
import { BusHealth, DeliveryMeta, deliverWithRetry, MessageBus, OutgoingMessage, Subscription } from './message-bus';
import type { Topic } from './topics';

/**
 * In-process adapter, used when KAFKA_BROKERS is not set (tests, and
 * production until Kafka exists there). Same semantics as Kafka where it
 * matters: one handler per group, per-key ordering, retries and dead letters.
 * Messages are not persisted: a crash loses what was in flight.
 */
export class InMemoryMessageBus implements MessageBus {
  readonly adapter = 'memory' as const;
  private readonly log = new Logger('InMemoryMessageBus');
  private readonly subs = new Map<Topic, Subscription[]>();
  /** Tail of the delivery chain per group+key, to keep per-key order. */
  private readonly chains = new Map<string, Promise<unknown>>();
  private readonly inflight = new Set<Promise<unknown>>();
  private offset = 0;
  private closed = false;
  /** Dead-lettered messages, for inspection in tests. */
  readonly deadLetters: { topic: Topic; message: OutgoingMessage; error: string }[] = [];

  constructor(private readonly retryBaseDelayMs = 500) {}

  async publish(topic: Topic, messages: OutgoingMessage[]): Promise<void> {
    if (this.closed) throw new Error('Bus closed');
    for (const m of messages) {
      // Serialise like Kafka would, so handlers never share object references with publishers.
      const raw: unknown = JSON.parse(JSON.stringify(m.value));
      const meta = { topic, key: m.key, partition: 0, offset: String(this.offset++) };
      for (const sub of this.subs.get(topic) ?? []) this.enqueue(sub, raw, meta);
    }
  }

  /** Chain the delivery after the previous one of the same group and key (per-key order). */
  private enqueue(sub: Subscription, raw: unknown, meta: DeliveryMeta) {
    const chainKey = `${sub.groupId}|${meta.topic}|${meta.key}`;
    const next = (this.chains.get(chainKey) ?? Promise.resolve()).then(() =>
      deliverWithRetry(sub, raw, meta, async (dlq, msg, error) => void this.deadLetters.push({ topic: dlq, message: msg, error: error.message }), (s) => this.log.warn(s), this.retryBaseDelayMs),
    );
    this.chains.set(chainKey, next);
    this.inflight.add(next);
    void next.finally(() => {
      this.inflight.delete(next);
      if (this.chains.get(chainKey) === next) this.chains.delete(chainKey);
    });
  }

  async subscribe(sub: Subscription): Promise<void> {
    const list = this.subs.get(sub.topic) ?? [];
    if (list.some((s) => s.groupId === sub.groupId)) throw new Error(`Group ${sub.groupId} already subscribed to ${sub.topic} in this process`);
    list.push(sub);
    this.subs.set(sub.topic, list);
  }

  /** Resolves once every delivery (including ones triggered by handlers) has finished. */
  async drain(): Promise<void> {
    while (this.inflight.size) await Promise.allSettled([...this.inflight]);
  }

  async health(): Promise<BusHealth> {
    return { ok: !this.closed, adapter: 'memory' };
  }

  async close(): Promise<void> {
    await this.drain();
    this.closed = true;
  }
}
