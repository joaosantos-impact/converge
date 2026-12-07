'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCurrency } from '@/app/providers';
import { TimeSeriesChart } from '@/components/metrics/TimeSeriesChart';
import { ChartSkeleton } from '@/components/skeletons';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import type { TimeChart, ValueFormat } from '@/lib/metrics';

interface DailyFlow {
  day: string;
  bought: number;
  sold: number;
  trades: number;
  assets: string[];
}

interface PortfolioHistoryData {
  points: { timestamp: string; value: number }[];
  flows: DailyFlow[];
}

const DAY_MS = 86_400_000;
const toDay = (iso: string) => Math.floor(Date.parse(iso) / DAY_MS);

async function fetchHistory(): Promise<PortfolioHistoryData> {
  const res = await fetch('/api/portfolio/history?range=all');
  if (!res.ok) throw new Error('Não foi possível carregar o histórico');
  return res.json();
}

/** Value line on top, that day's buys (up) and sells (down) below, both in the chosen currency. */
function buildChart(data: PortfolioHistoryData, rate: number, format: ValueFormat): TimeChart | null {
  if (data.points.length < 2 && data.flows.length === 0) return null;
  const x = data.points.map((p) => toDay(p.timestamp));
  const y = data.points.map((p) => p.value * rate);
  const flowDays = data.flows.map((f) => toDay(f.day));
  const first = Math.min(x[0] ?? Infinity, flowDays[0] ?? Infinity);
  const last = Math.max(x.at(-1) ?? -Infinity, flowDays.at(-1) ?? -Infinity);
  const byDay = new Map(data.flows.map((f) => [toDay(f.day), f]));
  // Every day gets a bar (0 when nothing was traded), so hovering any date answers "did I buy that day?".
  const days = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return {
    kind: 'time',
    xType: 'date',
    panes: [
      { height: 3, yScale: 'linear', format, series: [{ label: 'Valor do portfolio', x, y, style: 'area', color: 's1' }] },
      {
        height: 1,
        title: 'Compras e vendas por dia',
        yScale: 'linear',
        format,
        series: [
          { label: 'Compras', x: days, y: days.map((d) => (byDay.get(d)?.bought ?? 0) * rate), style: 'bars', color: 's3' },
          { label: 'Vendas', x: days, y: days.map((d) => -(byDay.get(d)?.sold ?? 0) * rate), style: 'bars', color: 's8' },
        ],
      },
    ],
  };
}

export function PortfolioHistory() {
  const { currency, rates } = useCurrency();
  const { data, isLoading, error } = useQuery({ queryKey: ['portfolio', 'history', 'all'], queryFn: fetchHistory, staleTime: 60_000 });
  const rate = currency === 'EUR' ? rates.EUR : currency === 'BTC' ? rates.BTC : 1;
  const format: ValueFormat = currency === 'EUR' ? 'eur' : currency === 'USD' ? 'usd' : 'num';
  const chart = useMemo(() => (data ? buildChart(data, rate, format) : null), [data, rate, format]);

  return (
    <section className="flex flex-col rounded-md border border-border bg-card">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-medium">Evolução do portfolio</h2>
        <InfoTip label="Sobre a evolução do portfolio">
          <p>O valor total das tuas exchanges ao longo do tempo, guardado a cada sincronização (um ponto por dia).</p>
          <p>Por baixo, quanto compraste (para cima) e vendeste (para baixo) em cada dia.</p>
          <InfoNote>Só entram as compras e vendas spot em dólares, euros ou stablecoins. O valor começa no dia em que ligaste a primeira exchange.</InfoNote>
        </InfoTip>
      </header>
      <div className="p-3 sm:p-4">
        {isLoading && <ChartSkeleton className="min-h-[360px] border-0 p-0" />}
        {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
        {data && !chart && <p className="py-16 text-center text-sm text-muted-foreground">O gráfico aparece depois de alguns dias de sincronizações.</p>}
        {chart && <TimeSeriesChart chart={chart} height={380} />}
      </div>
    </section>
  );
}
