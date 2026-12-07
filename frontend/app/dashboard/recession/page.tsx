'use client';

import { DashboardSkeleton } from '@/components/skeletons';
import { ChartView } from '@/components/metrics/MetricView';
import { ChartCard, SidePanel } from '@/components/layout/page';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { RiskGroupHeader, RiskInline, RiskMeter } from '@/components/metrics/RiskMeter';
import { formatDay, formatReading, formatValue, useRecessionRisk, type Reading, type RecessionDashboard } from '@/lib/metrics';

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
              <RecessionRiskTip data={data} />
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

/** How the aggregate is built, with today's numbers. */
function RecessionRiskTip({ data }: { data: RecessionDashboard }) {
  const r = (v: number | null) => formatValue(v, 'risk');
  const n = (v: number) => formatValue(v, 'num');
  const cats = data.categories.filter((c) => c.value !== null);
  const total = cats.reduce((sum, c) => sum + c.weight, 0);
  const count = (id: string) => data.indicators.filter((i) => i.category === id).length;
  return (
    <InfoTip label="Como se calcula o risco de recessão">
      <p className="font-medium">Como se calcula</p>
      <ol className="list-decimal space-y-1.5 pl-4">
        <li>Para cada indicador, vemos se o valor de hoje se parece mais com os valores que teve durante as recessões ou fora delas, desde 1947. Daí sai uma nota de 0 (nada parecido com uma recessão) a 1 (muito parecido).</li>
        <li>
          Cada categoria é a média dos seus indicadores:
          <ul className="mt-1 space-y-0.5">
            {data.categories.map((c) => (
              <li key={c.id} className="flex justify-between gap-4 tabular-nums">
                <span>
                  {c.label} <span className="text-muted-foreground">· {count(c.id)} {count(c.id) === 1 ? 'indicador' : 'indicadores'}</span>
                </span>
                <span className="font-medium">{r(c.value)}</span>
              </li>
            ))}
          </ul>
        </li>
        <li>
          O risco agregado é a média das categorias, mas as taxas de juro contam só {n(data.categories.find((c) => c.id === 'rates')?.weight ?? 0.2)}:
          <div className="mt-1 font-medium tabular-nums">
            ({cats.map((c) => (c.weight === 1 ? r(c.value) : `${n(c.weight)} × ${r(c.value)}`)).join(' + ')}) ÷ {n(total)} ≈ {r(data.summary)}
          </div>
        </li>
      </ol>
      <InfoNote>Os spreads de crédito ficam de fora. No gráfico, liga as linhas de cada categoria na legenda para as comparar com o agregado.</InfoNote>
    </InfoTip>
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
                <span className="text-sm font-medium tabular-nums">{i.reading ? headline(i.reading) : formatValue(i.value, 'risk')}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="min-w-0 flex-1">
                  <RiskMeter value={i.value} />
                </div>
                {i.reading && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">risco {formatValue(i.value, 'risk')}</span>}
              </div>
              <div className="text-[11px] text-muted-foreground first-letter:uppercase">{[i.reading && detail(i.reading), i.asOf && `dados até ${formatDay(i.asOf, { month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ')}</div>
            </li>
          ))}
      </ul>
    </section>
  );
}

/** The number a reader expects first: the rate itself where there is one, else the change. */
function headline(r: Reading): string {
  return r.level !== null ? formatReading(r.level, r.levelUnit) : formatReading(r.change, r.changeUnit, true);
}

/** The change the risk is measured on, when the headline did not already show it ("+0,2 p.p. em 3 meses"). */
function detail(r: Reading): string | null {
  if (r.change === null) return null;
  return r.level !== null ? `${formatReading(r.change, r.changeUnit, true)} ${r.period ?? ''}`.trim() : `variação ${r.period ?? ''}`.trim();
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
