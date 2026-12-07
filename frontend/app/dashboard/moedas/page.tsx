'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';
import { CoinTable, CoinTableSkeleton } from '@/components/coins/CoinTable';
import { COIN_PAGES, useCoins, withLive } from '@/lib/coins';
import { useLiveTickers } from '@/lib/live-tickers';
import { LiveBadge } from '@/components/coins/LiveBadge';

const PER_PAGE = 100;

export default function CoinsPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const { data, isLoading, isPlaceholderData, error, refetch } = useCoins(page);

  const symbols = useMemo(() => (data ?? []).map((c) => c.symbol), [data]);
  const { tickers, live } = useLiveTickers(symbols);

  const coins = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const all = (data ?? []).map((c) => withLive(c, tickers.get(c.symbol)));
    return needle ? all.filter((c) => c.name.toLowerCase().includes(needle) || c.symbol.toLowerCase().includes(needle)) : all;
  }, [data, q, tickers]);

  return (
    <div className="space-y-4">
      <PageInfo>
        <p>As maiores criptomoedas por capitalização de mercado, com o preço e a variação na última hora, no último dia e na última semana. Carrega numa moeda para ver o gráfico.</p>
        <InfoNote>
          Preço e variação de 24h ao vivo da Binance, segundo a segundo, para as moedas que lá são negociadas. O resto (1h, 7d, volume, oferta) vem da CoinGecko e
          atualiza a cada minuto. Informação de mercado, não aconselhamento financeiro.
        </InfoNote>
      </PageInfo>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full max-w-md items-center gap-4">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar moeda (ex.: Solana, ETH)" className="h-9 w-full max-w-xs" aria-label="Procurar moeda" />
          <LiveBadge live={live} />
        </div>
        <Pager page={page} onChange={setPage} busy={isPlaceholderData} />
      </div>

      {error && !data ? (
        <div className="rounded-md border border-border bg-card px-4 py-6 text-sm">
          <p className="text-destructive">{(error as Error).message}</p>
          <button type="button" onClick={() => void refetch()} className="mt-2 text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Tentar outra vez
          </button>
        </div>
      ) : isLoading ? (
        <CoinTableSkeleton />
      ) : coins.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma moeda encontrada nesta página.</p>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <CoinTable coins={coins} />
        </div>
      )}

      {!isLoading && coins.length > 20 && (
        <div className="flex justify-end">
          <Pager
            page={page}
            onChange={(p) => {
              setPage(p);
              // The dashboard scrolls inside <main>, not the window.
              document.querySelector('main')?.scrollTo({ top: 0 });
            }}
            busy={isPlaceholderData}
          />
        </div>
      )}
    </div>
  );
}

function Pager({ page, onChange, busy }: { page: number; onChange: (p: number) => void; busy: boolean }) {
  const btn = 'grid size-8 place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40';
  return (
    <nav className="flex items-center gap-1 text-sm" aria-label="Páginas" aria-busy={busy}>
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Página anterior">
        <ChevronLeft className="size-4" />
      </button>
      {Array.from({ length: COIN_PAGES }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          aria-current={p === page ? 'page' : undefined}
          className={`h-8 whitespace-nowrap rounded-sm px-2 text-xs tabular-nums transition-colors ${p === page ? 'bg-accent font-medium text-foreground' : 'hidden text-muted-foreground hover:text-foreground sm:block'}`}
        >
          {(p - 1) * PER_PAGE + 1}–{p * PER_PAGE}
        </button>
      ))}
      <button type="button" className={btn} disabled={page >= COIN_PAGES} onClick={() => onChange(page + 1)} aria-label="Página seguinte">
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
