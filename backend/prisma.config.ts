import fs from 'fs';
import path from 'path';
import { defineConfig } from 'prisma/config';

/**
 * Load DATABASE_URL from .env file.
 * process.env.DATABASE_URL first; then the monorepo root .env, then the local .env.
 */
function loadDatabaseUrl(): string {
  // An explicit DATABASE_URL always wins over .env, so a command pointed at a
  // local database can never fall through to the shared one in .env.
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const candidates = [
    path.resolve(process.cwd(), '..', '.env'),
    path.resolve(process.cwd(), '.env'),
  ];

  for (const envPath of candidates) {
    try {
      const content = fs.readFileSync(envPath, 'utf-8');
      const match = content.match(/^DATABASE_URL=["']?([^"'\r\n]+)["']?/m);
      if (match?.[1]) return match[1];
    } catch {
      // File doesn't exist, try next
    }
  }

  // Fallback for prisma generate (no DB needed); migrate deploy requires a real URL
  return 'postgresql://localhost:5432/dummy';
}

export default defineConfig({
  earlyAccess: true,
  schema: './prisma/schema.prisma',
  migrations: { path: './prisma/migrations' },
  datasource: {
    url: loadDatabaseUrl(),
  },
});
