'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useExchangeAccountDetails, useInvalidateExchangeAccounts, type ExchangeAccount } from '@/hooks/use-exchange-accounts';
import type { Integration } from '@/lib/integrations';
import { timeAgo } from '@/lib/relative-time';
import { ExchangeLogo } from './ExchangeLogo';

const fullDate = (d: string) => new Date(d).toLocaleString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** One connected account: what we keep about it, pause or resume its sync, remove it. */
export function AccountDetails({ account, integration, onRemove }: { account: ExchangeAccount; integration: Integration; onRemove: () => void }) {
  const { data: details, isLoading } = useExchangeAccountDetails(account.id);
  const invalidate = useInvalidateExchangeAccounts();
  const [active, setActive] = useState(account.isActive);
  const [saving, setSaving] = useState(false);

  const toggle = async (next: boolean) => {
    setActive(next);
    setSaving(true);
    try {
      const res = await fetch(`/api/exchange-accounts?id=${account.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isActive: next }), credentials: 'include' });
      if (!res.ok) throw new Error();
      toast.success(next ? 'Sincronização retomada' : 'Sincronização em pausa');
      invalidate();
    } catch {
      setActive(!next);
      toast.error('Não foi possível guardar. Tenta outra vez.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ExchangeLogo integration={integration} size={40} />
        <div className="min-w-0">
          <p className="truncate font-medium">{account.name}</p>
          <p className="text-xs text-muted-foreground">{integration.name}</p>
        </div>
      </div>

      <dl className="divide-y divide-border rounded-md border border-border text-sm">
        <Row label="Última sincronização" value={account.lastSyncAt ? <span title={fullDate(account.lastSyncAt)}>{timeAgo(account.lastSyncAt)}</span> : 'Ainda não sincronizou'} />
        <Row label="Trades na última sincronização" value={account.lastSyncTradeCount.toLocaleString('pt-PT')} />
        <Row label="Ligada em" value={account.createdAt ? fullDate(account.createdAt) : '—'} />
        <Row label="API Key" value={isLoading ? <Skeleton className="h-4 w-32" /> : <span className="font-mono text-xs">{details?.apiKeyPreview ?? '—'}</span>} />
      </dl>

      <label className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
        <span>
          <span className="block text-sm font-medium">Sincronizar esta conta</span>
          <span className="block text-xs text-muted-foreground">Em pausa, os saldos ficam como estão e deixam de ser atualizados.</span>
        </span>
        <Switch checked={active} onCheckedChange={toggle} disabled={saving} aria-label="Sincronizar esta conta" />
      </label>

      <p className="text-[11px] text-muted-foreground">{details?.hasPassphrase ? 'O secret e a passphrase ficam cifrados no servidor e nunca são mostrados.' : 'O secret fica cifrado no servidor e nunca é mostrado.'}</p>

      <Button variant="ghost" onClick={onRemove} className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive">
        <Trash2 className="size-4" aria-hidden />
        Remover conta
      </Button>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
