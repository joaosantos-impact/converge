'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ChartView } from '@/components/metrics/MetricView';
import { ChartCard, SidePanel } from '@/components/layout/page';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { Skeleton } from '@/components/ui/skeleton';
import { CoinIcon } from '@/components/coins/CoinIcon';
import { LiveBadge } from '@/components/coins/LiveBadge';
import { TickingPrice } from '@/components/coins/CoinTable';
import { changeTone, formatChange, formatSupply, useCoin, useMoney, withLive, type CoinDetail, type CoinMarket, type Tick } from '@/lib/coins';
import { useLiveTickers } from '@/lib/live-tickers';
import type { TimeChart } from '@/lib/metrics';

/** A log scale once the price has moved more than this many times (early years would be flat otherwise). */
const LOG_ABOVE = 20;

export default function CoinPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error } = useCoin(id);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageInfo>
        <p>Preço, capitalização e oferta da moeda, com o preço diário no gráfico.</p>
        <InfoNote>Dados da CoinGecko (último ano) e preços diários da Binance para os anos anteriores, quando a moeda lá existe. Informação de mercado, não aconselhamento financeiro.</InfoNote>
      </PageInfo>
      <Link href="/dashboard/moedas" className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" />
        Todas as moedas
      </Link>
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {isLoading && <CoinSkeleton />}
      {data && <CoinBody data={data} />}
    </div>
  );
}

const symbolsOf = (coin: CoinMarket) => [coin.symbol];

function CoinBody({ data }: { data: CoinDetail }) {
  const symbols = useMemo(() => symbolsOf(data.coin), [data.coin]);
  const { tickers, live } = useLiveTickers(symbols);
  const coin = withLive(data.coin, tickers.get(data.coin.symbol));
  const chart = useMemo(() => priceChart(data), [data]);
  return (
    <>
      <CoinHeader coin={coin} live={live && tickers.has(data.coin.symbol)} />
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ChartCard title="Preço">
          {chart ? <ChartView chart={chart} chartKey={`coin-${coin.id}`} height="fill" /> : <p className="py-16 text-center text-sm text-muted-foreground">Sem histórico de preços.</p>}
        </ChartCard>
        <SidePanel>
          <CoinStats coin={coin} />
        </SidePanel>
      </div>
    </>
  );
}

/** Price only: the provider gives a year of volume, which would sit squashed at the end of a 7-year axis. */
function priceChart({ coin, history }: CoinDetail): TimeChart | null {
  const { price } = history;
  if (price.t.length < 2) return null;
  const lo = Math.min(...price.v.filter((v) => v > 0));
  const log = Math.max(...price.v) / lo > LOG_ABOVE;
  return {
    kind: 'time',
    xType: 'date',
    panes: [
      { height: 3, yScale: log ? 'log' : 'linear', format: 'usd', series: [{ label: `Preço ${coin.symbol}`, x: price.t, y: price.v, style: 'area', color: 's1' }] },
    ],
  };
}

function CoinHeader({ coin, live }: { coin: CoinMarket & { tick: Tick }; live: boolean }) {
  const money = useMoney();
  const changes: [string, number | null][] = [
    ['1h', coin.change1h],
    ['7d', coin.change7d],
    ['30d', coin.change30d],
    ['1 ano', coin.change1y],
  ];
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="flex items-center gap-3">
        <CoinIcon coin={coin} size={40} />
        <div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-xl font-semibold">{coin.name}</h1>
            <span className="text-sm text-muted-foreground">{coin.symbol}</span>
            {coin.rank && <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground">#{coin.rank}</span>}
          </div>
          <div className="flex items-baseline gap-2">
            <TickingPrice value={money(coin.price)} tick={coin.tick} className="text-2xl font-semibold tabular-nums" />
            <span className={`text-sm font-medium tabular-nums ${changeTone(coin.change24h)}`}>{formatChange(coin.change24h)} <span className="font-normal text-muted-foreground">24h</span></span>
            {live && <LiveBadge live />}
          </div>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {changes.map(([label, v]) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={`tabular-nums ${changeTone(v)}`}>{formatChange(v)}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function Stat({ label, about, children }: { label: string; about?: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
      <dt className="flex items-center gap-1.5 text-muted-foreground">
        {label}
        {about && (
          <InfoTip label={`Sobre ${label}`} side="left">
            <p>{about}</p>
          </InfoTip>
        )}
      </dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function CoinStats({ coin }: { coin: CoinMarket }) {
  const money = useMoney();
  const fromAth = coin.price && coin.ath ? (coin.price / coin.ath - 1) * 100 : null;
  const supplyShare = coin.circulating && coin.maxSupply ? coin.circulating / coin.maxSupply : null;
  return (
    <dl className="divide-y divide-border rounded-md border border-border bg-card">
      <Stat label="Cap. de mercado" about="Preço vezes as moedas em circulação.">{money(coin.marketCap, true)}</Stat>
      <Stat label="Valor totalmente diluído" about="O que valeria a capitalização se todas as moedas que vão existir já estivessem em circulação.">{money(coin.fdv, true)}</Stat>
      <Stat label="Volume (24h)">{money(coin.volume24h, true)}</Stat>
      <Stat label="Mín. / máx. 24h">
        {money(coin.low24h)} <span className="text-muted-foreground">–</span> {money(coin.high24h)}
      </Stat>
      <Stat label="Em circulação" about="Moedas que já existem e podem ser negociadas.">
        {formatSupply(coin.circulating, coin.symbol)}
        {supplyShare !== null && (
          <div className="mt-1.5 h-1 w-32 overflow-hidden rounded-full bg-muted" title={`${Math.round(supplyShare * 100)}% da oferta máxima`}>
            <div className="h-full rounded-full bg-foreground/70" style={{ width: `${Math.min(100, supplyShare * 100)}%` }} />
          </div>
        )}
      </Stat>
      <Stat label="Oferta máxima" about="O número máximo de moedas que alguma vez vão existir. Muitas moedas não têm limite.">{coin.maxSupply ? formatSupply(coin.maxSupply, coin.symbol) : 'Sem limite'}</Stat>
      <Stat label="Máximo histórico">
        {money(coin.ath)}
        <div className="text-xs font-normal text-muted-foreground">
          {dateOf(coin.athDate)}
          {fromAth !== null && <span className={changeTone(fromAth)}> · {formatChange(fromAth)}</span>}
        </div>
      </Stat>
      <Stat label="Mínimo histórico">
        {money(coin.atl)}
        <div className="text-xs font-normal text-muted-foreground">{dateOf(coin.atlDate)}</div>
      </Stat>
    </dl>
  );
}

function CoinSkeleton() {
  return (
    <>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-7 w-32" />
        </div>
      </div>
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="min-h-[380px] rounded-md" />
        <Skeleton className="h-96 rounded-md" />
      </div>
    </>
  );
}
