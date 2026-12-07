'use client';

import { useMemo, useState } from 'react';
import { DashboardSkeleton } from '@/components/skeletons';
import { DcaBandsToggle } from '@/components/metrics/DcaBandsToggle';
import { withDcaBands } from '@/lib/dca-bands';
import { ChartView } from '@/components/metrics/MetricView';
import { RiskGroupHeader, RiskInline, RiskMeter } from '@/components/metrics/RiskMeter';
import { ChartCard, SidePanel } from '@/components/layout/page';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { formatDay, formatValue, useCryptoRisk, type RiskCategory, type RiskDashboard } from '@/lib/metrics';

const CATS: RiskCategory[] = ['price', 'onchain', 'social'];

/** Today's risk: the aggregate in the chart's title, its history, and every indicator (grouped, with each group's risk) beside it. */
export default function RiskSummaryPage() {
  const { data, isLoading, error } = useCryptoRisk();
  const [dca, setDca] = useState(false);
  const chart = useMemo(() => (data && dca ? withDcaBands(data.chart) : data?.chart), [data, dca]);
  if (error) return <p className="text-sm text-destructive">Não foi possível calcular o risco: {(error as Error).message}</p>;
  if (isLoading || !data || !chart) return <DashboardSkeleton side />;
  return (
    <>
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <ChartCard
          title={
            <>
              <span>Risco agregado</span>
              <RiskInline value={data.summary} className="text-lg" />
              <AggregateRiskTip data={data} />
              {data.asOf && <span className="text-xs font-normal text-muted-foreground">· dados até {formatDay(data.asOf)}</span>}
            </>
          }
          actions={<DcaBandsToggle value={dca} onChange={setDca} />}>
          <ChartView chart={chart} chartKey="crypto-risk" height="fill" />
        </ChartCard>
        <SidePanel>
          {CATS.map((cat) => (
            <IndicatorGroup key={cat} data={data} cat={cat} />
          ))}
        </SidePanel>
      </div>
    </>
  );
}

/** How the aggregate is built, with today's numbers. */
function AggregateRiskTip({ data }: { data: RiskDashboard }) {
  const r = (v: number | null) => formatValue(v, 'risk');
  const cats = data.categories.filter((c) => c.value !== null);
  const counted = (id: RiskCategory) => data.indicators.filter((i) => i.category === id && i.weight > 0).length;
  return (
    <InfoTip label="Como se calcula o risco agregado">
      <p className="font-medium">Como se calcula</p>
      <ol className="list-decimal space-y-1.5 pl-4">
        <li>Cada indicador dá uma nota de 0 a 1: 0 quando está como nos fundos dos ciclos anteriores, 1 quando está como nos topos.</li>
        <li>
          Cada categoria é a média dos seus indicadores:
          <ul className="mt-1 space-y-0.5">
            {data.categories.map((c) => (
              <li key={c.id} className="flex justify-between gap-4 tabular-nums">
                <span>
                  {c.label} <span className="text-muted-foreground">· {counted(c.id)} {counted(c.id) === 1 ? 'indicador' : 'indicadores'}</span>
                </span>
                <span className="font-medium">{r(c.value)}</span>
              </li>
            ))}
          </ul>
        </li>
        <li>
          O risco agregado é a média das categorias:
          <div className="mt-1 font-medium tabular-nums">
            ({cats.map((c) => r(c.value)).join(' + ')}) ÷ {cats.length} ≈ {r(data.summary)}
          </div>
        </li>
      </ol>
      <InfoNote>Os indicadores a cinzento não contam para a média. Antes de 2018 não há dados sociais e a média usa só o preço e o on-chain.</InfoNote>
      <InfoNote>No gráfico, liga as linhas de cada categoria na legenda para as comparar com o agregado.</InfoNote>
    </InfoTip>
  );
}

function IndicatorGroup({ data, cat }: { data: RiskDashboard; cat: RiskCategory }) {
  const category = data.categories.find((c) => c.id === cat);
  return (
    <section className="space-y-2">
      <RiskGroupHeader label={category?.label} value={category?.value ?? null} />
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {data.indicators
          .filter((i) => i.category === cat)
          .map((i) => (
            <li key={i.id} className="space-y-1.5 px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-1.5 text-sm">
                  <span className={`truncate ${i.weight === 0 ? 'text-muted-foreground' : ''}`}>{i.title}</span>
                  <InfoTip label={`Sobre ${i.title}`} side="left">
                    {i.about && <p>{i.about}</p>}
                    {i.scale && <InfoNote>{i.scale}</InfoNote>}
                    {i.weight === 0 && <InfoNote>Não conta para a média da categoria.</InfoNote>}
                  </InfoTip>
                </span>
                <span className="text-sm font-medium tabular-nums">{formatValue(i.value, 'risk')}</span>
              </div>
              <RiskMeter value={i.value} />
            </li>
          ))}
      </ul>
    </section>
  );
}
