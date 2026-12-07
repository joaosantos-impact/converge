import type { ConnectionOptions } from 'bullmq';

/** BullMQ connection options from a redis:// or rediss:// URL. */
export function bullmqConnection(url: string | undefined): { connection: ConnectionOptions } {
  if (!url || !(url.startsWith('redis://') || url.startsWith('rediss://'))) return { connection: { host: 'localhost', port: 6379 } };
  const u = new URL(url);
  return {
    connection: {
      host: u.hostname,
      port: parseInt(u.port || '6379', 10),
      password: u.password || undefined,
      username: u.username || undefined,
      tls: url.startsWith('rediss://') ? {} : undefined,
    },
  };
}
