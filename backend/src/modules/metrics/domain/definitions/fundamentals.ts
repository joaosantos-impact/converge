import type { Line, MetricOutput, Pane } from '../chart-spec';
import { fundamental, marketCap, onDaysOf, priceOver, ratio, toPct, yearAverage } from '../fundamentals';
import { from, last, TS, zip } from '../math/time-series';
import { bars, line } from './helpers';
import type { MetricContext, MetricDef } from './types';

const CAT = 'Fundamentais';
type Format = Pane['format'];

const EMPTY_NOTE = 'Sem dados para esta empresa: nem todas reportam todas as rubricas (os bancos, por exemplo, não separam ativo e passivo correntes).';
const SOURCE_NOTE = 'Fonte: relatórios 10-K e 10-Q na SEC (EDGAR), ajustados a desdobramentos de ações. Cada valor conta a partir do fim do trimestre a que se refere.';

function def(slug: string, title: string, subcategory: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory, assets: 'stock', description, compute };
}

interface StatOpts {
  label?: string;
  /** Only show the stat if the series has a value on or after this day (a P/E without current earnings has none). */
  freshFrom?: number;
  emptyNote?: string;
}

/** Panes plus the latest value of `main` as the stat; an explanatory note when there is no data. */
function output(panes: Pane[], main: TS, format: Format, opts: StatOpts = {}): MetricOutput {
  if (!main.t.length) return { chart: { kind: 'time', xType: 'date', panes: [] }, notes: [opts.emptyNote ?? EMPTY_NOTE] };
  const end = last(main);
  const value = end && end.t >= (opts.freshFrom ?? -Infinity) ? end.v : null;
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [{ label: opts.label ?? 'Último valor', value, format }], notes: [SOURCE_NOTE] };
}

const pane = (format: Format, series: Line[], extra: Partial<Pane> = {}): Pane => ({ height: 1, yScale: 'linear', format, series, ...extra });
const pricePane = (p: TS): Pane => ({ height: 1, yScale: 'log', format: 'usd', series: [line('Preço', p, { color: 'ink' })] });

/** Quarterly bars of one field, optionally with a second field as a line. */
function quarterly(field: Parameters<typeof fundamental>[1], label: string, format: Format, second?: [Parameters<typeof fundamental>[1], string]) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const main = await fundamental(ctx, field);
    const series = [bars(label, main, 's1')];
    const extra = second ? await fundamental(ctx, second[0]) : null;
    if (second && extra?.t.length) series.push(line(second[1], extra, { color: 's2' }));
    return output([pane(format, series)], main, format);
  };
}

/** Daily price ratio over a quarterly value, under the price. */
function valuation(label: string, over: (ctx: MetricContext, price: TS) => Promise<TS>) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const p = await ctx.price(ctx.asset);
    const r = await over(ctx, p);
    const freshFrom = (last(p)?.t ?? 0) - 7;
    const note = 'Sem valor hoje: o denominador (lucros, capital próprio ou receitas) não é positivo.';
    const out = output([pricePane(from(p, r.t[0] ?? 0)), pane('num', [line(label, r, { color: 's1' })], { height: 2, yScale: 'log' })], r, 'num', { label: 'Hoje', freshFrom });
    return out.stats?.[0]?.value === null && r.t.length ? { ...out, notes: [...(out.notes ?? []), note] } : out;
  };
}

const capOf = async (ctx: MetricContext, p: TS) => marketCap(p, await fundamental(ctx, 'shares'));

async function marketCapMetric(ctx: MetricContext): Promise<MetricOutput> {
  const cap = await capOf(ctx, await ctx.price(ctx.asset));
  return output([pane('usd', [line('Capitalização', cap, { color: 's1' })], { yScale: 'log' })], cap, 'usd', { label: 'Hoje' });
}

async function earningsYield(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const y = toPct(ratio(onDaysOf(await fundamental(ctx, 'epsTtm'), p), p));
  return output([pricePane(from(p, y.t[0] ?? 0)), pane('pct', [line('Earnings yield', y, { color: 's1' })], { height: 2, hlines: [{ y: 0 }] })], y, 'pct', { label: 'Hoje' });
}

async function dividends(ctx: MetricContext): Promise<MetricOutput> {
  const p = await ctx.price(ctx.asset);
  const dps = await fundamental(ctx, 'dpsTtm');
  const yieldPct = toPct(ratio(onDaysOf(dps, p), p));
  const panes = [pane('usd', [bars('Dividendo por ação (12 meses)', dps, 's1')]), pane('pct', [line('Dividend yield', yieldPct, { color: 's2' })])];
  return output(panes, dps, 'usd', { emptyNote: 'A empresa não declarou dividendos nos relatórios disponíveis.' });
}

async function quickRatio(ctx: MetricContext): Promise<MetricOutput> {
  const current = await fundamental(ctx, 'assetsCurrent');
  const inventory = onDaysOf(await fundamental(ctx, 'inventory'), current);
  const liquid = inventory.t.length ? zip(current, inventory, (a, b) => a - b) : current;
  const r = ratio(liquid, await fundamental(ctx, 'liabilitiesCurrent'));
  return output([pane('num', [bars('Rácio de liquidez imediata', r, 's1')], { hlines: [{ y: 1 }] })], r, 'num');
}

function quarterlyRatio(label: string, num: Parameters<typeof fundamental>[1], den: Parameters<typeof fundamental>[1], format: Format, hline?: number) {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const r = ratio(await fundamental(ctx, num), await fundamental(ctx, den));
    const shown = format === 'pct' ? toPct(r) : r;
    return output([pane(format, [bars(label, shown, 's1')], hline === undefined ? {} : { hlines: [{ y: hline }] })], shown, format);
  };
}

function returnOn(label: string, base: 'equity' | 'assets') {
  return async (ctx: MetricContext): Promise<MetricOutput> => {
    const r = toPct(ratio(await fundamental(ctx, 'netIncomeTtm'), yearAverage(await fundamental(ctx, base)), true));
    return output([pane('pct', [bars(label, r, 's1')], { hlines: [{ y: 0 }] })], r, 'pct');
  };
}

export const fundamentalsMetrics: MetricDef[] = [
  def('company-assets', 'Ativo da empresa', 'Balanço', 'Ativo total no fim de cada trimestre, e o ativo corrente (o que se converte em dinheiro em menos de um ano).', quarterly('assets', 'Ativo total', 'usd', ['assetsCurrent', 'Ativo corrente'])),
  def('company-debt', 'Dívida da empresa', 'Balanço', 'Dívida financeira no fim de cada trimestre: dívida de longo prazo (com a parte que vence no ano) mais papel comercial e empréstimos de curto prazo. Não inclui locações.', quarterly('debt', 'Dívida financeira', 'usd')),
  def('company-liabilities', 'Passivo da empresa', 'Balanço', 'Passivo total no fim de cada trimestre (tudo o que a empresa deve), e o passivo corrente (o que vence em menos de um ano).', quarterly('liabilities', 'Passivo total', 'usd', ['liabilitiesCurrent', 'Passivo corrente'])),
  def('outstanding-shares', 'Ações em circulação', 'Básicos', 'Número de ações em circulação em cada relatório, ajustado a desdobramentos. Uma descida indica recompras; uma subida, emissão de ações (diluição).', quarterly('shares', 'Ações em circulação', 'compact')),
  def('historical-market-capitalization', 'Capitalização bolsista histórica', 'Básicos', 'Preço diário vezes o número de ações em circulação do último relatório.', marketCapMetric),
  def('historical-and-forward-looking-eps', 'Resultado por ação (EPS)', 'Básicos', 'Resultado líquido por ação (diluído) dos últimos 12 meses, em cada trimestre. As estimativas futuras dos analistas são dados pagos e não estão incluídas.', quarterly('epsTtm', 'EPS (12 meses)', 'usd')),
  def('earnings-yield', 'Earnings yield', 'Básicos', 'EPS dos últimos 12 meses dividido pelo preço: o inverso do P/E, em percentagem. Compara-se diretamente com a taxa de juro das obrigações.', earningsYield),
  def('historical-dividends', 'Dividendos históricos', 'Básicos', 'Dividendos declarados por ação nos últimos 12 meses, e o dividend yield (dividendos a dividir pelo preço).', dividends),
  def('historical-and-forward-looking-pe-ratio', 'Rácio preço/lucro (P/E)', 'Rácios', 'Preço a dividir pelo EPS dos últimos 12 meses. Sem valor quando os lucros são negativos. O P/E futuro usa estimativas pagas e não está incluído.', valuation('P/E', async (ctx, p) => priceOver(p, await fundamental(ctx, 'epsTtm')))),
  def('pb-ratio', 'Rácio preço/valor contabilístico (P/B)', 'Rácios', 'Capitalização bolsista a dividir pelo capital próprio do último relatório.', valuation('P/B', async (ctx, p) => ratio(await capOf(ctx, p), onDaysOf(await fundamental(ctx, 'equity'), p), true))),
  def('price-to-sales-ratio', 'Rácio preço/vendas (P/S)', 'Rácios', 'Capitalização bolsista a dividir pelas receitas dos últimos 12 meses.', valuation('P/S', async (ctx, p) => ratio(await capOf(ctx, p), onDaysOf(await fundamental(ctx, 'revenueTtm'), p), true))),
  def('current-ratio', 'Rácio de liquidez geral', 'Rácios', 'Ativo corrente a dividir pelo passivo corrente. Abaixo de 1, as dívidas a um ano são maiores do que o que se converte em dinheiro nesse prazo.', quarterlyRatio('Liquidez geral', 'assetsCurrent', 'liabilitiesCurrent', 'num', 1)),
  def('quick-ratio', 'Rácio de liquidez imediata', 'Rácios', 'Ativo corrente sem inventários a dividir pelo passivo corrente: a liquidez sem contar com vender stock.', quickRatio),
  def('debt-to-assets-ratio', 'Dívida sobre ativo', 'Rácios', 'Dívida financeira a dividir pelo ativo total, em percentagem.', quarterlyRatio('Dívida / ativo', 'debt', 'assets', 'pct')),
  def('return-on-equity', 'Rendibilidade do capital próprio (ROE)', 'Rácios', 'Resultado líquido dos últimos 12 meses a dividir pelo capital próprio médio do ano.', returnOn('ROE', 'equity')),
  def('return-on-assets', 'Rendibilidade do ativo (ROA)', 'Rácios', 'Resultado líquido dos últimos 12 meses a dividir pelo ativo médio do ano.', returnOn('ROA', 'assets')),
];
