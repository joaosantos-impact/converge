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
                    <InfoNote>Como passa a 0–1: {i.method.charAt(0).toLowerCase() + i.method.slice(1)}.</InfoNote>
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
