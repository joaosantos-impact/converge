/**
 * Which parts of the backend run in this process. One codebase, several
 * process types, picked with PROCESS_ROLES (comma-separated):
 *
 * - api             HTTP API
 * - scheduler       cron that requests ingest runs
 * - ingest-worker   consumes ingest jobs, fetches and stores series
 * - metrics-worker  consumes ingest events, invalidates and warms the metrics cache
 *
 * Unset means all of them in one process (what a single small deployment runs);
 * "none" means none (CLI tools).
 */
export const ROLES = ['api', 'scheduler', 'ingest-worker', 'metrics-worker'] as const;
export type Role = (typeof ROLES)[number];

export function parseRoles(value: string | undefined): Set<Role> {
  if (!value || value.trim() === '' || value.trim() === 'all') return new Set(ROLES);
  if (value.trim() === 'none') return new Set();
  const out = new Set<Role>();
  for (const r of value.split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!(ROLES as readonly string[]).includes(r)) throw new Error(`Unknown process role "${r}" (expected ${ROLES.join(', ')})`);
    out.add(r as Role);
  }
  return out;
}

export function hasRole(role: Role, env = process.env): boolean {
  return parseRoles(env.PROCESS_ROLES).has(role);
}
