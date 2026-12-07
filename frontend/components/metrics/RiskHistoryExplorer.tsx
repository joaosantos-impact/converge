'use client';

import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ChartSkeleton } from '@/components/skeletons';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChartView } from '@/components/metrics/MetricView';
import { DcaBandsToggle } from '@/components/metrics/DcaBandsToggle';
import { Segmented } from '@/components/ui/segmented';
import { withDcaBands } from '@/lib/dca-bands';
import { formatValue, useCryptoRiskHistory, type ColorRole, type Line, type RiskCategory, type RiskHistory, type TimeChart } from '@/lib/metrics';
import { aggregateRisk, defaultSelection, type RiskView } from '@/lib/risk-aggregate';

const VIEWS: { id: RiskView; label: string }[] = [
  { id: 'summary', label: 'Resumo' },
  { id: 'price', label: 'Preço' },
  { id: 'onchain', label: 'On-chain' },
  { id: 'social', label: 'Social' },
];

const CATEGORY_LABEL: Record<RiskCategory, string> = { price: 'Preço', onchain: 'On-chain', social: 'Social' };
const MOVING_AVERAGES = [0, 7, 30, 90, 200];
// s1 (price) and s8 (risk) are taken by the two main lines.
const SLOTS: ColorRole[] = ['s2', 's3', 's4', 's5', 's6', 's7'];

/** Points where both x and y are finite. */
function toXY(t: number[], values: (number | null)[]): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < t.length; i++) {
    const v = values[i];
    if (v !== null && Number.isFinite(v)) {
      x.push(t[i]);
      y.push(v);
    }
  }
  return { x, y };
}

function buildChart(h: RiskHistory, risk: number[], selected: string[], view: RiskView, colorCoded: boolean): TimeChart {
  const riskLabel = view === 'summary' ? 'Risco agregado' : `Risco ${CATEGORY_LABEL[view].toLowerCase()}`;
  if (colorCoded) {
    const x: number[] = [];
    const y: number[] = [];
    const c: number[] = [];
    for (let i = 0; i < h.t.length; i++) {
      const p = h.price[i];
      const r = risk[i];
      if (p !== null && Number.isFinite(p) && Number.isFinite(r)) {
        x.push(h.t[i]);
        y.push(p);
        c.push(Math.min(1, Math.max(0, r)));
      }
    }
    return {
      kind: 'time',
      xType: 'date',
      panes: [{ height: 1, yScale: 'log', format: 'usd', series: [{ label: `BTC (cor = ${riskLabel.toLowerCase()})`, x, y, style: 'line', colorBy: c, width: 2 }] }],
    };
  }
  const indicatorLines: Line[] = h.indicators
    .filter((i) => selected.includes(i.id) && (view === 'summary' || i.category === view))
    .map((i, k) => ({ label: i.title, ...toXY(h.t, i.v), style: 'line', color: k < SLOTS.length ? SLOTS[k] : 'muted', width: 1, hidden: true, axis: 'right' }));
  return {
    kind: 'time',
    xType: 'date',
    panes: [
      {
        height: 1,
        yScale: 'log',
        format: 'usd',
        yLabel: 'Preço BTC (USD)',
        right: { yScale: 'linear', format: 'risk', yDomain: [0, 1], label: 'Risco' },
        series: [
          { label: 'Preço BTC', ...toXY(h.t, h.price), style: 'line', color: 's1', width: 1.5 },
          { label: riskLabel, ...toXY(h.t, risk), style: 'line', color: 's8', width: 1.5, axis: 'right' },
          ...indicatorLines,
        ],
        hlines: [{ y: 0.5, axis: 'right' }],
      },
    ],
  };
}

/**
 * Historical risk with ITC-style controls: pick the indicators, re-normalise
 * the average, smooth it, and switch between raw lines and a price line
 * coloured by risk. Everything is recomputed in the browser from one request.
 */
export function RiskHistoryExplorer({ view, onViewChange }: { view: RiskView; onViewChange: (v: RiskView) => void }) {
  const { data, isLoading, error } = useCryptoRiskHistory();
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [renorm, setRenorm] = useState(false);
  const [ma, setMa] = useState(0);
  const [colorCoded, setColorCoded] = useState(false);
  const [dca, setDca] = useState(false);

  const selected = useMemo(() => selection ?? (data ? defaultSelection(data) : new Set<string>()), [selection, data]);
  const risk = useMemo(() => (data ? aggregateRisk(data, selected, view, { movingAverage: ma, renormalize: renorm }) : []), [data, selected, view, ma, renorm]);
  const chart = useMemo(() => {
    if (!data) return null;
    const c = buildChart(data, risk, [...selected], view, colorCoded);
    return dca ? withDcaBands(c) : c;
  }, [data, risk, selected, view, colorCoded, dca]);
  const latest = useMemo(() => {
    for (let i = risk.length - 1; i >= 0; i--) if (Number.isFinite(risk[i])) return risk[i];
    return null;
  }, [risk]);

  if (error) return <p className="text-sm text-destructive">Não foi possível carregar o histórico: {(error as Error).message}</p>;
  if (isLoading || !data || !chart) return <ChartSkeleton className="min-h-[480px]" />;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelection(next);
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ViewTabs view={view} onChange={onViewChange} />
        <IndicatorPicker indicators={data.indicators} view={view} selected={selected} onToggle={toggle} onReset={selection === null ? undefined : () => setSelection(null)} />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <Segmented label="Re-normalizar" value={renorm} onChange={setRenorm} options={[{ value: false, label: 'Não' }, { value: true, label: 'Sim' }]} />
          <Segmented label="Média móvel" value={ma} onChange={setMa} options={MOVING_AVERAGES.map((n) => ({ value: n, label: n === 0 ? 'Nenhuma' : `${n}d` }))} />
          <Segmented label="Gráfico" value={colorCoded} onChange={setColorCoded} options={[{ value: false, label: 'Valores' }, { value: true, label: 'Cores' }]} />
          {/* The colour-coded view has no risk pane to put the bands on. */}
          {!colorCoded && <DcaBandsToggle value={dca} onChange={setDca} />}
        </div>
      </div>

      <div className="flex min-h-[380px] flex-1 flex-col rounded-md border border-border bg-card p-3 sm:p-4">
        <div className="mb-2 flex items-baseline gap-2 text-xs text-muted-foreground">
          <span>Valor atual</span>
          <span className="text-base font-semibold tabular-nums text-foreground">
            {formatValue(latest, 'risk')}
          </span>
          {(renorm || ma > 0) && <span>({[ma > 0 ? `média ${ma}d` : null, renorm ? 're-normalizado' : null].filter(Boolean).join(', ')})</span>}
        </div>
        <ChartView chart={chart} chartKey={`risk-history-${colorCoded ? 'color' : 'raw'}`} height="fill" />
      </div>
    </div>
  );
}

function ViewTabs({ view, onChange }: { view: RiskView; onChange: (v: RiskView) => void }) {
  return (
    <div className="flex items-center gap-0.5 rounded-sm bg-muted p-0.5" role="tablist" aria-label="Vista">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="tab"
          aria-selected={view === v.id}
          onClick={() => onChange(v.id)}
          className={`rounded-sm px-3 py-1 text-xs ${view === v.id ? 'bg-background font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}

type PickerProps = { indicators: RiskHistory['indicators']; view: RiskView; selected: Set<string>; onToggle: (id: string) => void; onReset?: () => void };

/** The indicators in the average, chosen in a menu instead of rows of chips above the chart. */
function IndicatorPicker({ indicators, view, selected, onToggle, onReset }: PickerProps) {
  const visible = indicators.filter((i) => view === 'summary' || i.category === view);
  const cats = (view === 'summary' ? (['price', 'onchain', 'social'] as RiskCategory[]) : [view]).map((c) => ({ c, items: visible.filter((i) => i.category === c) }));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-7 items-center gap-1.5 rounded-sm border border-border px-2.5 text-xs hover:bg-accent">
        Indicadores <span className="tabular-nums text-muted-foreground">{visible.filter((i) => selected.has(i.id)).length} de {visible.length}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[70vh] w-80 overflow-y-auto">
        {cats.length > 1
          ? /* One submenu per category. Moving diagonally into a submenu doesn't close it on
               the way: Radix keeps a safe triangle from the pointer to the submenu's edges. */
            cats.map(({ c, items }) => (
              <DropdownMenuSub key={c}>
                <DropdownMenuSubTrigger className="text-xs">
                  {CATEGORY_LABEL[c]}
                  <span className="ml-auto pl-3 text-muted-foreground">
                    {items.filter((i) => selected.has(i.id)).length}/{items.length}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-[70vh] w-80 overflow-y-auto">
                  <IndicatorItems items={items} selected={selected} onToggle={onToggle} />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))
          : cats.map(({ c, items }) => (
              <div key={c}>
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">{CATEGORY_LABEL[c]}</DropdownMenuLabel>
                <IndicatorItems items={items} selected={selected} onToggle={onToggle} />
              </div>
            ))}
        {onReset && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onReset} className="text-xs">Repor predefinição</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function IndicatorItems({ items, selected, onToggle }: { items: PickerProps['indicators']; selected: Set<string>; onToggle: (id: string) => void }) {
  return (
    <>
      {items.map((i) => (
        <DropdownMenuCheckboxItem key={i.id} checked={selected.has(i.id)} onCheckedChange={() => onToggle(i.id)} onSelect={(e) => e.preventDefault()} className="text-xs">
          {i.title}
          {i.weight === 0 && <span className="ml-auto text-[10px] text-muted-foreground">fora por omissão</span>}
        </DropdownMenuCheckboxItem>
      ))}
    </>
  );
}
