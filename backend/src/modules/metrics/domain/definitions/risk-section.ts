/**
 * The ITC "Risk" section as metric pages: each recession-risk category on its
 * own, credit spread risk, total crypto market cap risk and social risk for
 * crypto, stocks and metals. Every value is on the 0–1 scale.
 */
import type { ColorRole, Line, MetricOutput, TimeChart } from '../chart-spec';
import { computeRisk } from '../math/risk';
import { last, TS } from '../math/time-series';
import { creditSpreadRisk, RECESSION_CATEGORIES, RecessionCategory, recessionRisks } from '../recession-risk';
import { BTC_PRICE_RISK, totalCryptoMcap } from '../risk-models';
import { SocialMarket, socialRisk } from '../social-risk';
import { line, riskColoredPrice } from './helpers';
import { recessionRegions } from './macro-helpers';
import { riskHistoryOutput } from './risk-charts';
import type { MetricContext, MetricDef } from './types';

const CAT = 'Risco';
const SLOTS: ColorRole[] = ['s1', 's2', 's3', 's4', 's5', 's6'];

function def(slug: string, title: string, subcategory: string, description: string, compute: (ctx: MetricContext) => Promise<MetricOutput>): MetricDef {
  return { slug, title, category: CAT, subcategory, assets: 'none', description, compute };
}

/** A 0–1 risk pane: the risk painted by itself, and its parts as lines that start hidden. */
function riskPane(label: string, risk: TS, parts: { title: string; risk: TS }[] = []): TimeChart['panes'][number] {
  const lines: Line[] = parts.map((p, i) => line(p.title, p.risk, { color: SLOTS[i % SLOTS.length], width: 1, hidden: true }));
  return { height: 2, yScale: 'linear', format: 'risk', yDomain: [0, 1], hlines: [{ y: 0.5 }], series: [riskColoredPrice(label, risk, risk), ...lines] };
}

// ── Recession risk by category ──

const CATEGORY_PAGES: { id: RecessionCategory; slug: string; title: string }[] = [
  { id: 'employment', slug: 'employment-recession-risk', title: 'Risco de recessão: emprego' },
  { id: 'income', slug: 'national-income-and-product-recession-risk', title: 'Risco de recessão: rendimento e produto' },
  { id: 'production', slug: 'production-and-business-recession-risk', title: 'Risco de recessão: produção e empresas' },
  { id: 'rates', slug: 'interest-rates-recession-risk', title: 'Risco de recessão: taxas de juro' },
];

async function categoryRiskOutput(ctx: MetricContext, id: RecessionCategory): Promise<MetricOutput> {
  const { risks, byCategory } = await recessionRisks(ctx);
  const members = risks.filter((r) => r.ind.category === id).map((r) => ({ title: r.ind.title, risk: r.risk }));
  const risk = byCategory.get(id)!;
  return {
    chart: { kind: 'time', xType: 'date', regions: await recessionRegions(ctx), panes: [riskPane('Risco da categoria', risk, members)] },
    stats: [
      { label: 'Risco hoje', value: last(risk)?.v ?? null, format: 'risk' },
      { label: 'Indicadores', value: members.length, format: 'num' },
    ],
    notes: [`Indicadores: ${members.map((m) => m.title).join('; ')}. As áreas sombreadas são as recessões do NBER.`],
  };
}

const RECESSION_METHOD =
  'Para cada indicador ajustamos duas distribuições normais desde 1947, uma aos meses de recessão (NBER) e outra aos de expansão; a probabilidade de recessão dado o valor de hoje é reescalada de 0 a 1 e a categoria é a média dos seus indicadores.';

const recessionCategoryMetrics: MetricDef[] = CATEGORY_PAGES.map((p) => {
  const label = RECESSION_CATEGORIES.find((c) => c.id === p.id)!.label.toLowerCase();
  return def(p.slug, p.title, 'Recessão', `Risco de recessão nos EUA segundo os indicadores de ${label}. ${RECESSION_METHOD}`, (ctx) => categoryRiskOutput(ctx, p.id));
});

// ── Credit spread risk ──

async function creditSpreadRiskOutput(ctx: MetricContext): Promise<MetricOutput> {
  const { spread, risk } = await creditSpreadRisk(ctx);
  const panes: TimeChart['panes'] = [
    riskPane('Risco', risk),
    { height: 2, yScale: 'linear', format: 'pct', title: 'Spread Baa − Tesouro a 10 anos (pontos percentuais)', series: [line('Spread Baa − 10 anos', spread, { color: 's1' })] },
  ];
  return {
    chart: { kind: 'time', xType: 'date', regions: await recessionRegions(ctx), panes },
    stats: [
      { label: 'Risco hoje', value: last(risk)?.v ?? null, format: 'risk' },
      { label: 'Spread hoje', value: last(spread)?.v ?? null, format: 'pct' },
    ],
  };
}

// ── Total crypto market cap risk ──

async function totalMarketCapRiskOutput(ctx: MetricContext): Promise<MetricOutput> {
  const mcap = await totalCryptoMcap(ctx);
  if (mcap.t.length === 0) return { chart: { kind: 'time', xType: 'date', panes: [] }, notes: ['Sem dados de capitalização.'] };
  return riskHistoryOutput(mcap, computeRisk(mcap, BTC_PRICE_RISK), 'Capitalização total');
}

// ── Social risk ──

const SOCIAL_PAGES: { market: SocialMarket; slug: string; title: string; asset: string; assetLabel: string; about: string }[] = [
  { market: 'crypto', slug: 'crypto-social-risk', title: 'Risco social (crypto)', asset: 'btc', assetLabel: 'BTC', about: 'visitas às páginas da Wikipedia de Bitcoin, Ethereum e Cryptocurrency, e o Fear & Greed (média de 90 dias)' },
  { market: 'stocks', slug: 'stocks-social-risk', title: 'Risco social (ações)', asset: 'gspc', assetLabel: 'S&P 500', about: 'visitas às páginas da Wikipedia de Stock market, S&P 500 e Day trading' },
  { market: 'metals', slug: 'metals-social-risk', title: 'Risco social (metais)', asset: 'gold', assetLabel: 'Ouro', about: 'visitas às páginas da Wikipedia de Gold as an investment, Silver as an investment e Precious metal' },
];

async function socialRiskOutput(ctx: MetricContext, page: (typeof SOCIAL_PAGES)[number]): Promise<MetricOutput> {
  const s = await socialRisk(ctx, page.market);
  const price = await ctx.price(page.asset);
  const since = s.risk.t[0] ?? Infinity;
  const priceSince: TS = { t: price.t.filter((d) => d >= since), v: price.v.filter((_, i) => price.t[i] >= since) };
  const panes: TimeChart['panes'] = [
    { height: 2, yScale: 'log', format: 'usd', series: [riskColoredPrice(`${page.assetLabel} (cor = risco social)`, priceSince, s.risk)] },
    riskPane('Risco social', s.risk, s.parts),
  ];
  return { chart: { kind: 'time', xType: 'date', panes }, stats: [{ label: 'Risco hoje', value: last(s.risk)?.v ?? null, format: 'risk' }] };
}

const SOCIAL_METHOD =
  'Cada fonte é posta numa escala de 0 a 1 face ao seu próprio histórico (visitas: média exponencial de 14 dias face à média do último ano, entre os percentis 1 e 99) e o risco social é a média. Atenção muito acima do normal costuma coincidir com euforia perto de topos. A Wikipedia só tem dados desde julho de 2015, por isso o risco começa em meados de 2016.';

const socialMetrics: MetricDef[] = SOCIAL_PAGES.map((p) =>
  def(p.slug, p.title, 'Social', `Quanta atenção o mercado está a ter face ao seu histórico: ${p.about}. ${SOCIAL_METHOD}`, (ctx) => socialRiskOutput(ctx, p)),
);

export const riskSectionMetrics: MetricDef[] = [
  ...recessionCategoryMetrics,
  def(
    'credit-spread-risk',
    'Risco do spread de crédito',
    'Crédito',
    'Diferença entre o juro das obrigações de empresas Baa (Moody’s) e o do Tesouro a 10 anos. Spreads largos mostram stress no crédito e costumam acompanhar recessões. O risco é a probabilidade de recessão dado o spread, ajustada desde 1953 como nos outros indicadores macro, reescalada de 0 a 1.',
    creditSpreadRiskOutput,
  ),
  { ...def('total-market-cap-risk', 'Risco da capitalização total', 'Risco', 'Capitalização total do mercado crypto (soma das moedas que seguimos, sem stablecoins) entre a lei de potência dos fundos e a dos topos de ciclo, como no risco do BTC.', totalMarketCapRiskOutput), category: 'Preço' },
  ...socialMetrics,
];
