import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { InMemoryMessageBus } from './in-memory-message-bus';
import { KafkaMessageBus } from './kafka-message-bus';
import { MESSAGE_BUS, MessageBus } from './message-bus';

/** Kafka when KAFKA_BROKERS is set (comma-separated host:port), otherwise in-process. */
export function createBus(env = process.env): MessageBus {
  const brokers = env.KAFKA_BROKERS?.split(',').map((b) => b.trim()).filter(Boolean) ?? [];
  if (brokers.length === 0) return new InMemoryMessageBus();
  return new KafkaMessageBus({ brokers, clientId: env.KAFKA_CLIENT_ID || 'converge' });
}

@Global()
@Module({
  providers: [
    {
      provide: MESSAGE_BUS,
      useFactory: () => {
        const bus = createBus();
        new Logger('MessagingModule').log(`Message bus: ${bus.adapter}`);
        return bus;
      },
    },
  ],
  exports: [MESSAGE_BUS],
})
export class MessagingModule implements OnApplicationShutdown {
  constructor(@Inject(MESSAGE_BUS) private readonly bus: MessageBus) {}

  async onApplicationShutdown() {
    await this.bus.close();
  }
}
