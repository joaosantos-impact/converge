import { Logger } from '@nestjs/common';
import { BusHealth, deliverWithRetry, MessageBus, OutgoingMessage, Subscription } from './message-bus';
import type { Topic } from './topics';

/*
 * Kafka adapter on the official Confluent client (librdkafka), through its
 * KafkaJS-compatible API. The module is loaded lazily, only when Kafka is
 * configured, so environments without the native binary never touch it.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type KafkaJSModule = any;
type Producer = any;
type Consumer = any;

export interface KafkaMessageBusOptions {
  brokers: string[];
  clientId: string;
}

export class KafkaMessageBus implements MessageBus {
  readonly adapter = 'kafka' as const;
  private readonly log = new Logger('KafkaMessageBus');
  private mod: KafkaJSModule | null = null;
  private kafka: any = null;
  private producer: Producer | null = null;
  private producerReady: Promise<void> | null = null;
  private readonly consumers: Consumer[] = [];
  private closed = false;

  constructor(private readonly opts: KafkaMessageBusOptions) {}

  private async client() {
    if (!this.kafka) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      this.mod = require('@confluentinc/kafka-javascript').KafkaJS;
      this.kafka = new this.mod.Kafka({
        kafkaJS: { brokers: this.opts.brokers, clientId: this.opts.clientId, logLevel: this.mod.logLevel.WARN },
      });
    }
    return this.kafka;
  }

  private async ensureProducer(): Promise<Producer> {
    if (!this.producerReady) {
      this.producerReady = (async () => {
        const kafka = await this.client();
        // Idempotent producer: retries never duplicate or reorder messages within a partition.
        this.producer = kafka.producer({ kafkaJS: { idempotent: true, acks: -1, compression: this.mod.CompressionTypes.GZIP } });
        await this.producer.connect();
      })();
      this.producerReady.catch(() => (this.producerReady = null));
    }
    await this.producerReady;
    return this.producer;
  }

  async publish(topic: Topic, messages: OutgoingMessage[]): Promise<void> {
    if (this.closed) throw new Error('Bus closed');
    if (messages.length === 0) return;
    const producer = await this.ensureProducer();
    await producer.send({
      topic,
      messages: messages.map((m) => ({
        key: m.key,
        value: JSON.stringify(m.value),
        headers: { 'event-type': m.value.type, 'event-version': String(m.value.version), 'event-id': m.value.id },
      })),
    });
  }

  async subscribe(sub: Subscription): Promise<void> {
    const kafka = await this.client();
    const consumer = kafka.consumer({
      kafkaJS: { groupId: sub.groupId, fromBeginning: sub.fromBeginning ?? true, autoCommit: true },
      // Ingest jobs can take minutes (full history backfills); don't get kicked out of the group meanwhile.
      'max.poll.interval.ms': 15 * 60 * 1000,
    });
    await consumer.connect();
    await consumer.subscribe({ topics: [sub.topic] });
    await consumer.run({
      partitionsConsumedConcurrently: sub.concurrency ?? 1,
      eachMessage: ({ topic, partition, message }: any) => this.handle(sub, topic, partition, message),
    });
    this.consumers.push(consumer);
    this.log.log(`Consuming ${sub.topic} as ${sub.groupId} (concurrency ${sub.concurrency ?? 1})`);
  }

  private async handle(sub: Subscription, topic: string, partition: number, message: any) {
    const offset = String(message.offset);
    await deliverWithRetry(
      sub,
      decode(message.value),
      { topic, key: message.key?.toString() ?? '', partition, offset },
      (dlq, msg, error) => this.deadLetter(dlq, msg, error, topic, partition, offset),
      (s) => this.log.warn(s),
    );
  }

  private async deadLetter(dlq: Topic, msg: OutgoingMessage, error: Error, topic: string, partition: number, offset: string) {
    const producer = await this.ensureProducer();
    await producer.send({
      topic: dlq,
      messages: [
        {
          key: msg.key,
          value: JSON.stringify(msg.value),
          headers: {
            'dlq-error': error.message.slice(0, 1000),
            'dlq-source-topic': topic,
            'dlq-source-partition': String(partition),
            'dlq-source-offset': offset,
            'dlq-at': new Date().toISOString(),
          },
        },
      ],
    });
  }

  async health(): Promise<BusHealth> {
    const kafka = await this.client();
    const admin = kafka.admin();
    try {
      await admin.connect();
      const topics: string[] = await admin.listTopics();
      return { ok: true, adapter: 'kafka', detail: `${topics.length} topics` };
    } catch (err) {
      return { ok: false, adapter: 'kafka', detail: (err as Error).message };
    } finally {
      await admin.disconnect().catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    await Promise.allSettled(this.consumers.map((c) => c.disconnect()));
    if (this.producer) await this.producer.disconnect().catch(() => undefined);
  }
}

/** JSON payload; anything unparseable is kept (truncated) so it can be dead-lettered and inspected. */
function decode(value: Buffer | null | undefined): unknown {
  try {
    return JSON.parse(value?.toString() ?? 'null');
  } catch {
    return { unparseable: value?.toString().slice(0, 1000) };
  }
}
