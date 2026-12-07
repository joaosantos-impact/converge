'use client';

import { DashboardSkeleton } from '@/components/skeletons';
import { ChartView } from '@/components/metrics/MetricView';
import { ChartCard, SidePanel } from '@/components/layout/page';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { RiskGroupHeader, RiskInline, RiskMeter } from '@/components/metrics/RiskMeter';
import { formatDay, formatValue, useRecessionRisk, type RecessionDashboard } from '@/lib/metrics';

export default function RecessionPage() {
  const { data, isLoading, error } = useRecessionRisk();
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageInfo>
        <p>
          Para cada indicador, comparamos o valor de hoje com os valores que teve dentro e fora das recessões desde 1947. Daí sai a probabilidade de o valor vir
          de uma recessão, de 0 a 1. Cada categoria é a média dos seus indicadores, e o risco agregado é a média das categorias (as taxas de juro pesam 0,2).
        </p>
        <InfoNote>
          As distribuições usam toda a história desde 1947, por isso o risco de datas passadas é uma leitura retrospetiva. As zonas cinzentas são as recessões
          datadas pelo NBER. Informação de mercado, não aconselhamento financeiro.
        </InfoNote>
      </PageInfo>

      {error && <p className="text-sm text-destructive">Não foi possível calcular o risco: {(error as Error).message}</p>}
      {isLoading && <DashboardSkeleton side cards={5} />}
      {data && <RecessionBody data={data} />}
    </div>
  );
}

function RecessionBody({ data }: { data: RecessionDashboard }) {
  return (
    <>
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ChartCard
          title={
            <>
              <span>Risco agregado</span>
              <RiskInline value={data.summary} className="text-lg" />
              {data.asOf && <span className="text-xs font-normal text-muted-foreground">· dados até {formatDay(data.asOf, { month: 'short', year: 'numeric' })}</span>}
            </>
          }
        >
          <ChartView chart={data.chart} chartKey="recession-risk" height="fill" />
        </ChartCard>
        <SidePanel>
          {data.categories.map((c) => (
            <IndicatorGroup key={c.id} data={data} category={c} />
          ))}
          <CreditSpreads credit={data.credit} />
        </SidePanel>
      </div>

    </>
  );
}

/** "Taxa de desemprego (var. 3 meses)" → name and how it is measured (the latter goes in the tooltip). */
function splitTitle(title: string): [string, string | null] {
  const m = /^(.*?) \((var\. .+)\)$/.exec(title);
  return m ? [m[1], m[2]] : [title, null];
}

function IndicatorName({ title, about }: { title: string; about: string }) {
  const [name, measure] = splitTitle(title);
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate text-sm">{name}</span>
      {about && (
        <InfoTip label={`Sobre ${name}`} side="left">
          <p>{about}</p>
          {measure && <InfoNote>Medido como {measure.replace('var.', 'variação em')}.</InfoNote>}
        </InfoTip>
      )}
    </span>
  );
}

function IndicatorGroup({ data, category }: { data: RecessionDashboard; category: RecessionDashboard['categories'][number] }) {
  const weight = category.weight !== 1 && <span className="font-normal normal-case tracking-normal text-muted-foreground">peso {formatValue(category.weight, 'num')}</span>;
  return (
    <section className="space-y-2">
      <RiskGroupHeader label={category.label} value={category.value} extra={weight} />
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {data.indicators
          .filter((i) => i.category === category.id)
          .map((i) => (
            <li key={i.id} className="space-y-1.5 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <IndicatorName title={i.title} about={i.about} />
                <span className="text-sm font-medium tabular-nums">{formatValue(i.value, 'risk')}</span>
              </div>
              <RiskMeter value={i.value} />
              {i.asOf && <div className="text-[11px] text-muted-foreground">Dados até {formatDay(i.asOf, { month: 'short', year: 'numeric' })}</div>}
            </li>
          ))}
      </ul>
    </section>
  );
}

function CreditSpreads({ credit }: { credit: RecessionDashboard['credit'] }) {
  return (
    <section className="space-y-2">
      <RiskGroupHeader
        label={
          <>
            Spreads de crédito
            <InfoTip label="Sobre os spreads de crédito" side="left">
              <p>Diferença entre o juro das obrigações de empresas e o do Tesouro. Sobe quando o mercado teme incumprimentos.</p>
              <InfoNote>Fica fora do risco agregado.</InfoNote>
            </InfoTip>
          </>
        }
      />
      <ul className="divide-y divide-border rounded-md border border-border bg-card">
        {credit.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <IndicatorName title={c.title} about={c.about} />
            <span className="text-sm font-medium tabular-nums">{c.value === null ? '—' : `${formatValue(c.value, 'num')} p.p.`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
