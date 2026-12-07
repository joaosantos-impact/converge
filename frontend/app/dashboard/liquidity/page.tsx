'use client';

import { DashboardSkeleton } from '@/components/skeletons';
import { ChartView } from '@/components/metrics/MetricView';
import { ChartCard, SidePanel } from '@/components/layout/page';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';
import { RiskGroupHeader, RiskInline } from '@/components/metrics/RiskMeter';
import { formatDay, formatValue, useLiquidityRisk, type LiquidityDashboard } from '@/lib/metrics';

export default function LiquidityPage() {
  const { data, isLoading, error } = useLiquidityRisk();
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageInfo>
        <p>
          Um único fator que resume cinco medidas de liquidez nos EUA desde 2003: a taxa dos fed funds, a taxa a 2 anos, o dólar, a variação do balanço da
          Fed e a variação do M2. Perto de 1, a liquidez está tão apertada como nos momentos mais apertados desde 2003; perto de 0, tão folgada como nos mais
          folgados.
        </p>
        <InfoNote>
          Cada medida é padronizada, orientada para que mais aperto dê um valor mais alto, e combinada na primeira componente principal. O fator é suavizado
          com uma média de 6 meses e posto em percentil contra a sua própria história, por isso o valor de datas passadas é uma leitura retrospetiva. Zonas
          cinzentas: recessões NBER. Informação de mercado, não aconselhamento financeiro.
        </InfoNote>
      </PageInfo>

      {error && <p className="text-sm text-destructive">Não foi possível calcular o risco: {(error as Error).message}</p>}
      {isLoading && <DashboardSkeleton side />}
      {data && <LiquidityBody data={data} />}
    </div>
  );
}

function LiquidityBody({ data }: { data: LiquidityDashboard }) {
  return (
    <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <ChartCard
        title={
          <>
            <span>Risco de liquidez</span>
            <RiskInline value={data.value} className="text-lg" />
            <LiquidityRiskTip data={data} />
            {data.asOf && <span className="text-xs font-normal text-muted-foreground">· dados até {formatDay(data.asOf, { month: 'short', year: 'numeric' })}</span>}
          </>
        }
      >
        <ChartView chart={data.chart} chartKey="liquidity-risk" height="fill" />
      </ChartCard>
      <SidePanel>
        <section className="space-y-2">
          <RiskGroupHeader
            label={
              <>
                Peso no fator
                <InfoTip label="Sobre os pesos" side="left">
                  <p>Quanto cada medida conta para o fator. Quanto maior o peso, mais o risco de liquidez acompanha essa medida.</p>
                  <InfoNote>O fator explica {formatValue(data.explained === null ? null : data.explained * 100, 'pct')} da variação conjunta das cinco medidas.</InfoNote>
                </InfoTip>
              </>
            }
          />
          <Loadings loadings={data.loadings} />
        </section>
      </SidePanel>
    </div>
  );
}

const weight = (w: number) => w.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** How the factor is built, with today's weights and value. */
function LiquidityRiskTip({ data }: { data: LiquidityDashboard }) {
  const pct = data.value === null ? null : Math.round(data.value * 100);
  return (
    <InfoTip label="Como se calcula o risco de liquidez">
      <p className="font-medium">Como se calcula</p>
      <ol className="list-decimal space-y-1.5 pl-4">
        <li>Juntamos cinco medidas de quanto dinheiro há a circular nos EUA. Cada uma é posta na mesma escala e virada de forma a que mais aperto dê um valor mais alto.</li>
        <li>
          As cinco são somadas num único número, com mais peso para as que andam mais juntas:
          <ul className="mt-1 space-y-0.5 font-medium tabular-nums">
            {data.loadings.map((l, k) => (
              <li key={l.id}>
                {k > 0 ? '+ ' : ''}
                {weight(l.weight)} × {l.label.replace(/ \(.*\)$/, '')}
              </li>
            ))}
          </ul>
        </li>
        <li>Esse número é suavizado com a média dos últimos 6 meses e comparado com todos os meses desde 2003.</li>
      </ol>
      {pct !== null && (
        <p className="font-medium">
          Hoje: {formatValue(data.value, 'risk')}, ou seja, a liquidez está mais apertada do que em {pct}% dos meses desde 2003.
        </p>
      )}
      <InfoNote>Os pesos de cada medida estão na barra lateral.</InfoNote>
    </InfoTip>
  );
}

function Loadings({ loadings }: { loadings: LiquidityDashboard['loadings'] }) {
  const max = Math.max(...loadings.map((l) => Math.abs(l.weight)), 0.01);
  return (
    <ul className="divide-y divide-border rounded-md border border-border bg-card">
      {loadings.map((l) => (
        <li key={l.id} className="space-y-1.5 px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm">{l.label}</span>
              {l.about && (
                <InfoTip label={`Sobre ${l.label}`} side="left">
                  <p>{l.about}</p>
                </InfoTip>
              )}
            </span>
            <span className="text-sm font-medium tabular-nums">{weight(l.weight)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted">
            <div className="h-1.5 rounded-full bg-primary/70" style={{ width: `${(Math.abs(l.weight) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
