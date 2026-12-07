'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { InfoTip } from '@/components/ui/info-tip';
import { Skeleton } from '@/components/ui/skeleton';
import { changeTone, formatChange, formatSupply, useMoney, type CoinMarket, type Tick } from '@/lib/coins';
import { usePrefetchOnIntent } from '@/lib/prefetch';
import { CoinIcon } from './CoinIcon';
import { Sparkline } from './Sparkline';

type SortKey = 'rank' | 'name' | 'price' | 'change1h' | 'change24h' | 'change7d' | 'marketCap' | 'volume24h' | 'circulating';

interface Column {
  key: SortKey;
  label: string;
  /** Hidden below this breakpoint, so the table fits a phone. */
  cls?: string;
  about?: string;
}

const COLUMNS: Column[] = [
  { key: 'rank', label: '#', cls: 'w-8 sm:w-10' },
  { key: 'name', label: 'Moeda' },
  { key: 'price', label: 'Preço' },
  { key: 'change1h', label: '1h', cls: 'hidden lg:table-cell' },
  { key: 'change24h', label: '24h', cls: 'hidden sm:table-cell' },
  { key: 'change7d', label: '7d', cls: 'hidden sm:table-cell' },
  { key: 'marketCap', label: 'Cap. de mercado', cls: 'hidden md:table-cell', about: 'Preço vezes as moedas em circulação.' },
  { key: 'volume24h', label: 'Volume (24h)', cls: 'hidden lg:table-cell', about: 'Valor negociado nas últimas 24 horas, em todas as exchanges.' },
  { key: 'circulating', label: 'Em circulação', cls: 'hidden 2xl:table-cell', about: 'Moedas que já existem e podem ser negociadas.' },
];

const value = (c: CoinMarket, key: SortKey): number | string => (key === 'name' ? c.name.toLowerCase() : (c[key] ?? -Infinity));

function useSorted(coins: Row[]) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'rank', desc: false });
  const sorted = useMemo(() => {
    const dir = sort.desc ? -1 : 1;
    return [...coins].sort((a, b) => {
      const va = value(a, sort.key);
      const vb = value(b, sort.key);
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
    });
  }, [coins, sort]);
  // Numbers start from the biggest; rank and name from the top of the list.
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'rank' && key !== 'name' }));
  return { sorted, sort, toggle };
}

type Row = CoinMarket & { tick?: Tick };

export function CoinTable({ coins }: { coins: Row[] }) {
  const { sorted, sort, toggle } = useSorted(coins);
  const money = useMoney();
  const intent = usePrefetchOnIntent();
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border text-xs text-muted-foreground">
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : undefined} className={`h-10 px-2 font-medium sm:px-3 ${c.key === 'name' ? 'text-left' : 'text-right'} ${c.cls ?? ''}`}>
                <span className={`inline-flex items-center gap-1 ${c.key === 'name' ? '' : 'flex-row-reverse'}`}>
                  <button type="button" onClick={() => toggle(c.key)} className={`inline-flex items-center gap-0.5 whitespace-nowrap hover:text-foreground ${sort.key === c.key ? 'text-foreground' : ''}`}>
                    {c.label}
                    {sort.key === c.key && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                  </button>
                  {c.about && (
                    <InfoTip label={`Sobre ${c.label}`}>
                      <p>{c.about}</p>
                    </InfoTip>
                  )}
                </span>
              </th>
            ))}
            <th scope="col" className="hidden h-10 px-3 text-right font-medium md:table-cell">7 dias</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sorted.map((c) => {
            const href = `/dashboard/moedas/${c.id}`;
            return (
              <tr key={c.id} className="relative transition-colors hover:bg-accent/50">
                <td className="px-2 py-2.5 sm:px-3 text-right text-xs tabular-nums text-muted-foreground">{c.rank ?? '—'}</td>
                <td className="px-2 py-2.5 sm:px-3">
                  <Link href={href} {...intent(href)} className="flex min-w-0 max-w-[7.5rem] items-center gap-2 sm:gap-2.5 after:absolute sm:max-w-[15rem] after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">
                    <CoinIcon coin={c} size={22} />
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{c.symbol.length > 6 ? `${c.symbol.slice(0, 6)}…` : c.symbol}</span>
                  </Link>
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 text-right font-medium tabular-nums sm:px-3">
                  <TickingPrice value={money(c.price)} tick={c.tick} />
                  {/* Phones have no room for the 24h column: the change goes under the price. */}
                  <div className={`text-xs font-normal sm:hidden ${changeTone(c.change24h)}`}>{formatChange(c.change24h)}</div>
                </td>
                <Change v={c.change1h} cls="hidden lg:table-cell" />
                <Change v={c.change24h} cls="hidden sm:table-cell" />
                <Change v={c.change7d} cls="hidden sm:table-cell" />
                <td className="hidden whitespace-nowrap px-2 py-2.5 sm:px-3 text-right tabular-nums md:table-cell">{money(c.marketCap, true)}</td>
                <td className="hidden whitespace-nowrap px-2 py-2.5 sm:px-3 text-right tabular-nums lg:table-cell">{money(c.volume24h, true)}</td>
                <td className="hidden whitespace-nowrap px-2 py-2.5 sm:px-3 text-right tabular-nums text-muted-foreground 2xl:table-cell">{formatSupply(c.circulating, c.symbol.length > 6 ? '' : c.symbol)}</td>
                <td className="hidden px-3 py-1.5 md:table-cell">
                  <Sparkline values={c.sparkline} className="ml-auto h-9 w-28" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Remounts on every new price so the up/down wash plays again. */
export function TickingPrice({ value, tick, className = '' }: { value: string; tick?: Tick; className?: string }) {
  return (
    <span key={value} className={`-mx-1 rounded-sm px-1 ${tick === 'up' ? 'tick-up' : tick === 'down' ? 'tick-down' : ''} ${className}`}>
      {value}
    </span>
  );
}

function Change({ v, cls = '' }: { v: number | null; cls?: string }) {
  return <td className={`whitespace-nowrap px-2 py-2.5 sm:px-3 text-right tabular-nums ${changeTone(v)} ${cls}`}>{formatChange(v)}</td>;
}

export function CoinTableSkeleton() {
  return (
    <div className="space-y-px overflow-hidden rounded-md border border-border bg-card" aria-busy="true" aria-label="A carregar moedas">
      <div className="h-10 border-b border-border" />
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-3">
          <Skeleton className="h-3 w-5" />
          <Skeleton className="size-6 rounded-full" />
          <Skeleton className="h-3 w-32" />
          <Skeleton className="ml-auto h-3 w-20" />
          <Skeleton className="hidden h-3 w-14 sm:block" />
          <Skeleton className="hidden h-3 w-24 md:block" />
          <Skeleton className="hidden h-7 w-28 md:block" />
        </div>
      ))}
    </div>
  );
}
