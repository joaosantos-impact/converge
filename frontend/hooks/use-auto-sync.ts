'use client';

import { useCallback, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { newIdempotencyKey, postIdempotent } from '@/lib/idempotency';

/**
 * Sync status for the whole dashboard. The heavy work runs on the server (an 8-hourly cron plus
 * the "Sincronizar" button); this only shows whether a sync is running and starts one on demand.
 *
 * Every component shares one react-query entry, so however many use it there is a single request:
 * every few seconds while a sync runs, once a minute otherwise, and none while the tab is hidden.
 */

const STATUS_KEY = ['sync', 'status'] as const;
const STALE_RUNNING_MS = 10 * 60 * 1000; // "running" older than this is a crashed sync
const PENDING_MS = 60 * 1000; // after a click, show "syncing" until the server picks the job up
const POLL_SYNCING_MS = 3 * 1000;
const POLL_IDLE_MS = 60 * 1000;

interface SyncStatus {
  lastSyncAt: number | null;
  syncing: boolean;
  canSync: boolean;
  /** When the user last asked for a sync that the server has not started yet. */
  pendingSince: number | null;
}

interface SyncResponse {
  canSync?: boolean;
  lastSync?: { status?: string; startedAt?: string } | null;
}

function refreshPortfolio(queryClient: QueryClient) {
  for (const key of ['portfolio', 'trades', 'exchange-accounts']) queryClient.invalidateQueries({ queryKey: [key] });
}

function toStatus(data: SyncResponse, prev: SyncStatus | undefined, now = Date.now()): SyncStatus {
  const startedAt = data.lastSync?.startedAt ? Date.parse(data.lastSync.startedAt) : null;
  const running = data.lastSync?.status === 'running' && startedAt !== null && now - startedAt < STALE_RUNNING_MS;
  const pending = prev?.pendingSince ?? null;
  const stillPending = pending !== null && now - pending < PENDING_MS && (startedAt === null || startedAt < pending);
  return {
    lastSyncAt: startedAt ?? prev?.lastSyncAt ?? null,
    syncing: running || stillPending,
    canSync: typeof data.canSync === 'boolean' ? data.canSync : (prev?.canSync ?? true),
    pendingSince: stillPending ? pending : null,
  };
}

async function fetchStatus(queryClient: QueryClient): Promise<SyncStatus> {
  const prev = queryClient.getQueryData<SyncStatus>(STATUS_KEY);
  const res = await fetch('/api/sync');
  if (!res.ok) throw new Error(`Erro ${res.status}`);
  const next = toStatus(await res.json(), prev);
  // A sync just finished: the portfolio, trades and accounts have new data.
  if (prev?.syncing && !next.syncing) refreshPortfolio(queryClient);
  return next;
}

type TriggerResult = { ok: boolean; started?: boolean; error?: string };

function useTriggerSync(status: SyncStatus | undefined, setError: (e: string | null) => void) {
  const queryClient = useQueryClient();
  const patch = useCallback(
    (p: Partial<SyncStatus>) => queryClient.setQueryData<SyncStatus>(STATUS_KEY, (s) => ({ lastSyncAt: null, syncing: false, canSync: true, pendingSince: null, ...s, ...p })),
    [queryClient],
  );
  return useCallback(async (): Promise<TriggerResult> => {
    if (status?.syncing) return { ok: false, error: 'Sync já em curso' };
    setError(null);
    patch({ syncing: true, pendingSince: Date.now() });
    try {
      // One key per click: a retried request gets the first answer instead of queueing a second sync.
      const res = await postIdempotent('/api/sync', undefined, newIdempotencyKey());
      const body: { status?: string; error?: string; message?: string } = await res.json().catch(() => ({}));
      if (res.ok && (body.status === 'started' || body.status === 'queued')) return { ok: true, started: true };
      patch({ syncing: false, pendingSince: null, ...(res.ok ? { lastSyncAt: Date.now(), canSync: false } : {}), ...(res.status === 429 ? { canSync: false } : {}) });
      if (res.ok) refreshPortfolio(queryClient);
      if (res.ok) return { ok: true };
      const error = res.status === 429 ? body.error || 'Aguarda antes de sincronizar novamente' : body.message || body.error || `Erro ${res.status}`;
      if (res.status !== 429) setError(error);
      return { ok: false, error };
    } catch (e) {
      const error = e instanceof Error ? e.message : 'Erro de rede';
      patch({ syncing: false, pendingSince: null });
      setError(error);
      return { ok: false, error };
    } finally {
      queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    }
  }, [status?.syncing, patch, queryClient, setError]);
}

export function useAutoSync() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => fetchStatus(queryClient),
    staleTime: POLL_SYNCING_MS,
    refetchInterval: (q) => (q.state.data?.syncing ? POLL_SYNCING_MS : POLL_IDLE_MS),
    retry: false,
  });
  const triggerSync = useTriggerSync(data, setError);
  return {
    lastSyncAt: data?.lastSyncAt ? new Date(data.lastSyncAt) : null,
    syncing: data?.syncing ?? false,
    canSync: data?.canSync ?? true,
    error,
    triggerSync,
  };
}

/** Call after an action that starts a sync on the server (e.g. connecting an exchange). */
export function useSyncStarted() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.setQueryData<SyncStatus>(STATUS_KEY, (s) => ({ lastSyncAt: null, canSync: true, ...s, syncing: true, pendingSince: Date.now() }));
    queryClient.invalidateQueries({ queryKey: STATUS_KEY });
  }, [queryClient]);
}
