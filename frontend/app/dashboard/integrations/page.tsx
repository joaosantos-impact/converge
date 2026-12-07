'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { PageInfo } from '@/components/layout/page-info';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAutoSync, useSyncStarted } from '@/hooks/use-auto-sync';
import { useBackToClose } from '@/hooks/use-back-to-close';
import { useExchangeAccounts, useInvalidateExchangeAccounts, type ExchangeAccount } from '@/hooks/use-exchange-accounts';
import { EXCHANGE_INTEGRATIONS, getIntegrationById, type Integration } from '@/lib/integrations';
import { timeAgo } from '@/lib/relative-time';
import { runUndoable } from '@/lib/undo';
import { AccountDetails } from '@/components/integrations/AccountDetails';
import { ConnectForm } from '@/components/integrations/ConnectForm';
import { ExchangeLogo } from '@/components/integrations/ExchangeLogo';

type Panel = { kind: 'connect'; integration: Integration } | { kind: 'details'; account: ExchangeAccount; integration: Integration } | null;

export default function IntegrationsPage() {
  return (
    <Suspense fallback={<IntegrationsSkeleton />}>
      <Integrations />
    </Suspense>
  );
}

/** ?add=binance opens the connect form (links from elsewhere, e.g. the empty portfolio). */
function usePanel(): [Panel, (p: Panel) => void] {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [panel, setPanel] = useState<Panel>(null);
  const fromUrl = search.get('add');
  const urlIntegration = fromUrl ? getIntegrationById(fromUrl) : undefined;
  const current: Panel = panel ?? (urlIntegration ? { kind: 'connect', integration: urlIntegration } : null);
  const set = useCallback(
    (p: Panel) => {
      setPanel(p);
      if (!p && fromUrl) router.replace(pathname, { scroll: false });
    },
    [fromUrl, pathname, router],
  );
  return [current, set];
}

function Integrations() {
  const { data: accounts = [], isLoading, error } = useExchangeAccounts();
  const invalidate = useInvalidateExchangeAccounts();
  const queryClient = useQueryClient();
  const sync = useAutoSync();
  const syncStarted = useSyncStarted();
  const [panel, setPanel] = usePanel();
  const close = useCallback(() => setPanel(null), [setPanel]);
  useBackToClose(!!panel, close);

  const countBy = useMemo(() => accounts.reduce((m, a) => m.set(a.exchange, (m.get(a.exchange) ?? 0) + 1), new Map<string, number>()), [accounts]);

  // Optimistic remove with undo: the DELETE is only sent when the undo toast closes.
  const remove = (account: ExchangeAccount) => {
    const key = ['exchange-accounts'];
    const before = queryClient.getQueryData<ExchangeAccount[]>(key);
    close();
    runUndoable({
      message: `${account.name} removida`,
      apply: () => queryClient.setQueryData<ExchangeAccount[]>(key, (xs = []) => xs.filter((a) => a.id !== account.id)),
      revert: () => queryClient.setQueryData(key, before),
      errorMessage: `Não foi possível remover ${account.name}`,
      commit: async ({ keepalive }) => {
        const res = await fetch(`/api/exchange-accounts?id=${account.id}`, { method: 'DELETE', credentials: 'include', keepalive });
        if (!res.ok) throw new Error(String(res.status));
        invalidate();
        queryClient.invalidateQueries({ queryKey: ['portfolio'] });
        queryClient.invalidateQueries({ queryKey: ['trades'] });
      },
    });
  };


  if (isLoading) return <IntegrationsSkeleton />;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <PageInfo>
        <p>Liga as tuas exchanges com uma chave só de leitura para importar saldos e trades. As chaves ficam cifradas e testamos cada uma antes de a guardar.</p>
      </PageInfo>
      {error && <p className="text-sm text-destructive">Não foi possível carregar as tuas contas: {(error as Error).message}</p>}

      {accounts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium">
              Contas ligadas <span className="font-normal text-muted-foreground">· {accounts.length}</span>
            </h2>
            <Button variant="outline" size="sm" onClick={() => void sync.triggerSync()} disabled={sync.syncing || !sync.canSync}>
              <RefreshCw className={`size-3.5 ${sync.syncing ? 'animate-spin' : ''}`} aria-hidden />
              {sync.syncing ? 'A sincronizar' : 'Sincronizar agora'}
            </Button>
          </div>
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {accounts.map((a) => {
              const integration = getIntegrationById(a.exchange);
              return integration ? (
                <li key={a.id}>
                  <AccountRow account={a} integration={integration} onOpen={() => setPanel({ kind: 'details', account: a, integration })} />
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-medium">{accounts.length ? 'Ligar outra exchange' : 'Liga a tua primeira exchange'}</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {EXCHANGE_INTEGRATIONS.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => setPanel({ kind: 'connect', integration: i })} className="group flex w-full items-center gap-3 rounded-md border border-border bg-card p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/40">
                <ExchangeLogo integration={i} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{i.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{countBy.get(i.id) ? `${countBy.get(i.id)} ${countBy.get(i.id) === 1 ? 'conta ligada' : 'contas ligadas'}` : i.description}</span>
                </span>
                <Plus className="size-4 text-muted-foreground transition-colors group-hover:text-foreground" aria-label="Ligar" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <PanelSheet panel={panel} onClose={close} existing={panel?.kind === 'connect' ? countBy.get(panel.integration.id) ?? 0 : 0} onConnected={() => (close(), invalidate(), syncStarted())} onRemove={remove} />
    </div>
  );
}

function AccountRow({ account, integration, onOpen }: { account: ExchangeAccount; integration: Integration; onOpen: () => void }) {
  const status = !account.isActive ? { label: 'Em pausa', dot: 'bg-muted-foreground' } : account.lastSyncAt ? { label: 'Ativa', dot: 'bg-success' } : { label: 'À espera da 1.ª sincronização', dot: 'bg-amber-500' };
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-accent/40">
      <ExchangeLogo integration={integration} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{account.name}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={`size-1.5 rounded-full ${status.dot}`} aria-hidden />
          {status.label}
          {account.lastSyncAt && <span className="hidden sm:inline">· sincronizada {timeAgo(account.lastSyncAt)}</span>}
        </span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </button>
  );
}

/** Dialog on desktop, bottom drawer on phones. */
function PanelSheet({ panel, onClose, existing, onConnected, onRemove }: { panel: Panel; onClose: () => void; existing: number; onConnected: () => void; onRemove: (a: ExchangeAccount) => void }) {
  const isMobile = useIsMobile();
  if (!panel) return null;
  const title = panel.kind === 'connect' ? `Ligar ${panel.integration.name}` : 'Conta ligada';
  const description = panel.kind === 'connect' ? 'Precisas de uma chave de API só de leitura.' : 'Estado da sincronização e credenciais.';
  const body =
    panel.kind === 'connect' ? (
      <ConnectForm integration={panel.integration} existing={existing} onSuccess={onConnected} onCancel={onClose} />
    ) : (
      <AccountDetails key={panel.account.id} account={panel.account} integration={panel.integration} onRemove={() => onRemove(panel.account)} />
    );
  if (isMobile) {
    return (
      <Drawer open onOpenChange={(o) => !o && onClose()}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          <div className="max-h-[75svh] overflow-y-auto px-4 pb-6">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function IntegrationsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8" aria-busy="true">
      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-32 rounded-md" />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[66px] rounded-md" />
        ))}
      </div>
    </div>
  );
}
