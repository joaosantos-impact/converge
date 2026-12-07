import { macroMetric, MacroSpec, PaneSpec, SeriesSpec } from './macro-helpers';
import type { MetricDef } from './types';

const BN = 1e9;
const MN = 1e6;
const K = 1e3;

const NIP = 'Rendimento e produto';
const MBF = 'Moeda, banca e finanças';
const PR = 'Preços';
const EMP = 'Emprego';
const PROD = 'Produção e empresas';
const RE = 'Imobiliário';

function M(slug: string, title: string, category: string, subcategory: string, description: string, panes: PaneSpec[], extra: Partial<MacroSpec> = {}): MetricDef {
  return macroMetric({ slug, title, category, subcategory, description, panes, ...extra });
}

/** A level pane plus a year-over-year pane for the same series. */
function levelAndYoy(id: string, label: string, format: PaneSpec['format'], mul = 1, log = true): PaneSpec[] {
  return [
    { series: [[id, label, 'level', mul]], format, log, height: 3 },
    { series: [[id, `${label} (var. anual)`, 'yoy']], format: 'pct', title: 'Variação anual', height: 2, hlines: [{ y: 0 }], bars: true },
  ];
}

/** Share of an asset class held by the top 1%, the next 9%, the next 40% and the bottom half (Fed DFA). */
function wealthShares(slug: string, title: string, what: string, ids: [string, string, string, string]): MetricDef[] {
  const labels = ['Top 1%', '90–99%', '50–90%', 'Metade de baixo'];
  return [M(slug, title, EMP, 'Distribuição do rendimento', `Parte dos ${what} das famílias dos EUA detida por cada grupo de percentis de riqueza (Fed, Distributional Financial Accounts).`, [
    { series: ids.map((id, i) => [id, labels[i]] as SeriesSpec), format: 'pct' },
  ], { recessions: false })];
}

const yoyPane = (id: string, label: string): PaneSpec => ({ series: [[id, label, 'yoy']], format: 'pct', hlines: [{ y: 0 }] });

export const macroMetrics: MetricDef[] = [
  // ── Rendimento e produto ──
  M('gross-domestic-product', 'PIB dos EUA', NIP, 'PIB e PNB', 'Produto interno bruto, nominal e real (preços de 2017), em taxa anualizada. Em baixo, o crescimento real trimestral anualizado. Zonas cinzentas: recessões NBER.', [
    { series: [['GDP', 'PIB nominal', 'level', BN], ['GDPC1', 'PIB real (2017)', 'level', BN]], format: 'usd', log: true, height: 3 },
    { series: [['A191RL1Q225SBEA', 'Crescimento real anualizado']], format: 'pct', title: 'Crescimento trimestral anualizado', height: 2, hlines: [{ y: 0 }], bars: true },
  ]),
  M('gross-domestic-product-per-capita', 'PIB real per capita', NIP, 'PIB e PNB', 'PIB real por habitante, em dólares de 2017.', levelAndYoy('A939RX0Q048SBEA', 'PIB real per capita', 'usd')),
  M('gross-national-product', 'PNB dos EUA', NIP, 'PIB e PNB', 'Produto nacional bruto (inclui rendimentos de residentes no estrangeiro), nominal e real.', [
    { series: [['GNP', 'PNB nominal', 'level', BN], ['GNPC96', 'PNB real (2017)', 'level', BN]], format: 'usd', log: true },
  ]),
  M('gross-domestic-income', 'Rendimento interno bruto (GDI)', NIP, 'PIB e PNB', 'O PIB medido pelo lado dos rendimentos. Em teoria igual ao PIB; na prática difere pela discrepância estatística.', [
    { series: [['GDI', 'GDI nominal', 'level', BN], ['A261RX1Q020SBEA', 'GDI real (2017)', 'level', BN]], format: 'usd', log: true },
  ]),
  M('average-of-gdp-gdi', 'Média do PIB e do GDI', NIP, 'PIB e PNB', 'Média real do PIB e do GDI, uma estimativa da atividade menos ruidosa do que qualquer uma das duas.', levelAndYoy('LB0000091Q020SBEA', 'Média PIB/GDI real', 'usd', BN)),
  M('gross-national-income', 'Rendimento nacional bruto (RNB)', NIP, 'PIB e PNB', 'Rendimento nacional bruto, nominal e real.', [
    { series: [['A023RC1Q027SBEA', 'RNB nominal', 'level', BN], ['A023RX1Q020SBEA', 'RNB real (2017)', 'level', BN]], format: 'usd', log: true },
  ]),
  M('imports-of-goods-and-services', 'Importações de bens e serviços', NIP, 'PIB e PNB', 'Importações dos EUA em taxa anualizada.', levelAndYoy('IMPGS', 'Importações', 'usd', BN)),
  M('exports-of-goods-and-services', 'Exportações de bens e serviços', NIP, 'PIB e PNB', 'Exportações dos EUA em taxa anualizada.', levelAndYoy('EXPGS', 'Exportações', 'usd', BN)),
  M('net-exports-of-goods-and-services', 'Exportações líquidas', NIP, 'PIB e PNB', 'Exportações menos importações. Negativo: défice comercial.', [
    { series: [['NETEXP', 'Exportações líquidas', 'level', BN]], format: 'usd', hlines: [{ y: 0 }], bars: true },
  ]),
  M('total-national-debt', 'Dívida federal', NIP, 'Dívida', 'Dívida pública federal total e em percentagem do PIB.', [
    { series: [['GFDEBTN', 'Dívida federal', 'level', MN]], format: 'usd', log: true, height: 3 },
    { series: [['GFDEGDQ188S', 'Dívida / PIB']], format: 'pct', title: 'Em % do PIB', height: 2 },
  ]),
  M('federal-surplus-deficit', 'Saldo orçamental federal (mensal)', NIP, 'Dívida', 'Excedente ou défice do governo federal em cada mês, e a soma de 12 meses.', [
    { series: [['MTSDS133FMS', 'Saldo mensal', 'level', MN]], format: 'usd', hlines: [{ y: 0 }], bars: true },
  ], { from: '1980-01-01' }),
  M('federal-surplus-deficit-total', 'Saldo orçamental federal (anual)', NIP, 'Dívida', 'Excedente ou défice por ano fiscal, em dólares e em percentagem do PIB.', [
    { series: [['FYFSD', 'Saldo anual', 'level', MN]], format: 'usd', hlines: [{ y: 0 }], bars: true },
    { series: [['FYFSGDA188S', 'Saldo / PIB']], format: 'pct', title: 'Em % do PIB', hlines: [{ y: 0 }], bars: true },
  ]),
  M('personal-saving-rate', 'Taxa de poupança das famílias', NIP, 'Poupança e investimento', 'Poupança pessoal em percentagem do rendimento disponível.', [{ series: [['PSAVERT', 'Taxa de poupança']], format: 'pct' }]),
  M('gross-private-domestic-investment', 'Investimento privado', NIP, 'Poupança e investimento', 'Investimento privado interno bruto (empresas, habitação e inventários).', levelAndYoy('GPDI', 'Investimento privado', 'usd', BN)),
  M('corporate-profits-after-tax', 'Lucros das empresas após impostos', NIP, 'Poupança e investimento', 'Lucros das empresas dos EUA após impostos, em taxa anualizada.', levelAndYoy('CP', 'Lucros após impostos', 'usd', BN)),
  M('net-saving', 'Poupança nacional líquida', NIP, 'Poupança e investimento', 'Poupança nacional bruta menos o consumo de capital fixo.', [
    { series: [['W201RC1Q027SBEA', 'Poupança nacional líquida', 'level', BN]], format: 'usd', hlines: [{ y: 0 }] },
  ]),
  M('average-hourly-earnings', 'Salário médio por hora', NIP, 'Rendimento e despesa pessoal', 'Salário médio por hora no setor privado. Em baixo, a variação anual comparada com a inflação (CPI).', [
    { series: [['CES0500000003', 'Salário por hora']], format: 'usd', height: 3 },
    { series: [['CES0500000003', 'Salários (var. anual)', 'yoy'], ['CPIAUCSL', 'Inflação CPI', 'yoy']], format: 'pct', title: 'Variação anual', height: 2, hlines: [{ y: 0 }] },
  ]),
  M('average-hours-worked-per-week', 'Horas semanais trabalhadas', NIP, 'Rendimento e despesa pessoal', 'Média de horas por semana no setor privado e na indústria.', [
    { series: [['AWHAETP', 'Setor privado'], ['AWHMAN', 'Indústria']], format: 'num' },
  ]),
  M('indexes-of-aggregate-weekly-hours-of-production-and-nonsupervisory-employees', 'Índice de horas agregadas', NIP, 'Rendimento e despesa pessoal', 'Total de horas trabalhadas por semana pelos trabalhadores de produção e não supervisores (2002 = 100).', levelAndYoy('AWHI', 'Horas agregadas', 'num', 1, false)),
  M('real-median-usual-weekly-earnings', 'Salário semanal mediano real', NIP, 'Rendimento e despesa pessoal', 'Salário semanal mediano dos trabalhadores a tempo inteiro, em dólares de 1982–84.', [{ series: [['LES1252881600Q', 'Salário semanal mediano real']], format: 'usd' }]),
  M('real-personal-income', 'Rendimento pessoal real', NIP, 'Rendimento e despesa pessoal', 'Rendimento pessoal em dólares de 2017.', levelAndYoy('RPI', 'Rendimento pessoal real', 'usd', BN)),
  M('real-personal-income-excluding-transfer-receipts', 'Rendimento pessoal real sem transferências', NIP, 'Rendimento e despesa pessoal', 'Rendimento pessoal real sem as transferências do Estado. Um dos indicadores que o NBER usa para datar recessões.', levelAndYoy('W875RX1', 'Rendimento real sem transferências', 'usd', BN)),
  M('real-disposable-personal-income', 'Rendimento disponível real', NIP, 'Rendimento e despesa pessoal', 'Rendimento depois de impostos, em dólares de 2017.', levelAndYoy('DSPIC96', 'Rendimento disponível real', 'usd', BN)),
  M('real-disposable-personal-income-per-capita', 'Rendimento disponível real per capita', NIP, 'Rendimento e despesa pessoal', 'Rendimento disponível real por habitante, em dólares de 2017.', levelAndYoy('A229RX0', 'Rendimento disponível per capita', 'usd')),
  M('federal-government-current-tax-receipts', 'Receitas fiscais federais', NIP, 'Rendimento e despesa pessoal', 'Receitas correntes de impostos do governo federal, em taxa anualizada.', levelAndYoy('W006RC1Q027SBEA', 'Receitas fiscais', 'usd', BN)),

  // ── Moeda, banca e finanças ──
  M('dxy', 'Índice do dólar (DXY)', MBF, 'Câmbios', 'O dólar contra um cabaz de seis moedas (DXY, Yahoo) e contra um cabaz alargado ponderado pelo comércio (Fed).', [
    { series: [['yahoo.dxy.close', 'DXY']], format: 'num', height: 1 },
    { series: [['DTWEXBGS', 'Dólar alargado (Fed)']], format: 'num', height: 1, title: 'Índice alargado da Fed' },
  ]),
  M('currency-in-circulation', 'Moeda em circulação', MBF, 'Dados monetários', 'Notas e moedas em circulação.', levelAndYoy('CURRCIR', 'Moeda em circulação', 'usd', BN)),
  M('m1-supply', 'Massa monetária M1', MBF, 'Dados monetários', 'M1: moeda, depósitos à ordem e (desde 2020) depósitos de poupança. A quebra de maio de 2020 é uma mudança de definição.', levelAndYoy('M1SL', 'M1', 'usd', BN)),
  M('m2-supply', 'Massa monetária M2', MBF, 'Dados monetários', 'M2: M1 mais depósitos a prazo pequenos e fundos do mercado monetário de retalho.', levelAndYoy('M2SL', 'M2', 'usd', BN)),
  M('retail-money-market-funds', 'Fundos do mercado monetário (retalho)', MBF, 'Dados monetários', 'Ativos em fundos do mercado monetário de investidores particulares.', [{ series: [['WRMFNS', 'Fundos monetários de retalho', 'level', BN]], format: 'usd', area: true }]),
  M('fed-total-assets', 'Balanço da Fed', MBF, 'Dados monetários', 'Ativos totais da Reserva Federal. Sobe com compras de ativos (QE) e desce com o QT.', [
    { series: [['WALCL', 'Ativos da Fed', 'level', MN]], format: 'usd', area: true, height: 3 },
    { series: [['WALCL', 'Variação anual', 'diff12', MN]], format: 'usd', title: 'Variação em 12 meses', height: 2, bars: true, hlines: [{ y: 0 }] },
  ], { from: '2002-12-01' }),
  M('overnight-reverse-repurchase-agreements', 'Reverse repo overnight (ON RRP)', MBF, 'Dados monetários', 'Liquidez que fundos monetários e bancos estacionam na Fed durante a noite. Quando desce, essa liquidez volta ao mercado.', [{ series: [['RRPONTSYD', 'ON RRP', 'level', BN]], format: 'usd', area: true }], { from: '2013-09-01' }),
  M('treasury-deposits-with-federal-reserve-banks', 'Conta do Tesouro na Fed (TGA)', MBF, 'Dados monetários', 'Saldo da conta geral do Tesouro na Fed. Quando sobe, retira liquidez ao sistema.', [{ series: [['WTREGEN', 'TGA', 'level', MN]], format: 'usd', area: true }]),
  M('federal-funds-target-range', 'Intervalo-alvo dos fed funds', MBF, 'Taxas de juro', 'Os limites superior e inferior da taxa diretora da Fed (desde dez. 2008) e a taxa efetiva.', [
    { series: [['DFEDTARU', 'Limite superior', 'level', 1, 's8'], ['DFEDTARL', 'Limite inferior', 'level', 1, 's1'], ['DFF', 'Taxa efetiva', 'level', 1, 'ink']], format: 'pct' },
  ], { from: '2008-12-16' }),
  M('effective-federal-funds-rate', 'Taxa efetiva dos fed funds', MBF, 'Taxas de juro', 'Taxa a que os bancos se emprestam reservas durante a noite, desde 1954.', [{ series: [['DFF', 'Fed funds efetiva']], format: 'pct' }]),
  M('yield-rates', 'Taxas do Tesouro por prazo', MBF, 'Taxas de juro', 'Rendibilidade das obrigações do Tesouro a prazo constante, de 1 mês a 30 anos.', [
    { series: [['DGS1MO', '1 mês'], ['DGS3MO', '3 meses'], ['DGS6MO', '6 meses'], ['DGS1', '1 ano'], ['DGS2', '2 anos'], ['DGS5', '5 anos'], ['DGS10', '10 anos'], ['DGS30', '30 anos']], format: 'pct' },
  ]),
  M('yield-spreads', 'Spreads da curva de rendimentos', MBF, 'Taxas de juro', '10 anos menos 2 anos e 10 anos menos 3 meses. Abaixo de zero, a curva está invertida — o que antecedeu as últimas recessões.', [
    { series: [['T10Y2Y', '10A − 2A'], ['T10Y3M', '10A − 3M']], format: 'pct', hlines: [{ y: 0 }] },
  ]),
  M('real-interest-rates', 'Taxas de juro reais', MBF, 'Taxas de juro', 'Rendibilidade das obrigações indexadas à inflação (TIPS) a 5, 10 e 30 anos.', [
    { series: [['DFII5', '5 anos'], ['DFII10', '10 anos'], ['DFII30', '30 anos']], format: 'pct', hlines: [{ y: 0 }] },
  ]),
  M('real-interest-spreads', 'Spreads das taxas reais', MBF, 'Taxas de juro', 'Diferença entre as taxas reais a 30 e a 5 anos, e a inflação implícita (breakeven) a 5 e 10 anos.', [
    { series: [['T10YIE', 'Breakeven 10 anos'], ['T5YIE', 'Breakeven 5 anos']], format: 'pct', title: 'Inflação implícita' },
  ]),
  M('deposits', 'Depósitos nos bancos', MBF, 'Banca', 'Depósitos em todos os bancos comerciais dos EUA.', levelAndYoy('DPSACBW027SBOG', 'Depósitos', 'usd', BN)),
  M('consumer-loans', 'Crédito ao consumo dos bancos', MBF, 'Banca', 'Empréstimos ao consumo nos bancos comerciais.', levelAndYoy('CLSACBW027SBOG', 'Crédito ao consumo', 'usd', BN)),
  M('consumer-credit-outstanding', 'Crédito ao consumo total', MBF, 'Banca', 'Todo o crédito ao consumo em dívida (cartões, automóvel, estudantes).', levelAndYoy('TOTALSL', 'Crédito ao consumo', 'usd', MN)), // FRED: millions of dollars
  M('delinquency-rate', 'Taxas de incumprimento', MBF, 'Banca', 'Percentagem de empréstimos com pagamentos em atraso nos bancos comerciais.', [
    { series: [['DRALACBS', 'Todos os empréstimos'], ['DRCCLACBS', 'Cartões de crédito'], ['DRCLACBS', 'Crédito ao consumo'], ['DRSREACBS', 'Habitação']], format: 'pct' },
  ]),
  M('loans-and-leases', 'Empréstimos e leasing', MBF, 'Banca', 'Empréstimos e leasing no crédito bancário.', levelAndYoy('TOTLL', 'Empréstimos e leasing', 'usd', BN)),
  M('total-assets', 'Ativos dos bancos', MBF, 'Banca', 'Ativos totais dos bancos comerciais dos EUA.', levelAndYoy('TLAACBW027SBOG', 'Ativos', 'usd', BN)),
  M('total-liabilities', 'Passivos dos bancos', MBF, 'Banca', 'Passivos totais dos bancos comerciais dos EUA.', levelAndYoy('TLBACBW027SBOG', 'Passivos', 'usd', BN)),
  M('net-percentage-of-banks-tightening-loan-standards', 'Bancos a apertar o crédito', MBF, 'Banca', 'Percentagem líquida de bancos que apertaram os critérios de crédito a empresas grandes e médias (inquérito SLOOS da Fed). Acima de zero, o crédito está a ficar mais difícil.', [
    { series: [['DRTSCILM', 'Aperto dos critérios']], format: 'pct', hlines: [{ y: 0 }] },
  ]),
  M('net-percentage-of-banks-reporting-stronger-demand-for-loans', 'Procura de crédito pelas empresas', MBF, 'Banca', 'Percentagem líquida de bancos que reportam mais procura de crédito por empresas grandes e médias (SLOOS).', [
    { series: [['DRSDCILM', 'Procura mais forte']], format: 'pct', hlines: [{ y: 0 }] },
  ]),
  M('smoothed-recession-probabilities', 'Probabilidade de recessão', MBF, 'Recessões', 'Probabilidade suavizada de recessão (modelo de Chauvet e Piger, a partir de emprego, produção, rendimento e vendas).', [{ series: [['RECPROUSM156N', 'Probabilidade']], format: 'pct', area: true }]),
  M('economic-policy-uncertainty-categorical-indices', 'Incerteza política por categoria', MBF, 'Recessões', 'Índices de incerteza da política económica por tema (Baker, Bloom e Davis), a partir da frequência de notícias que falam de incerteza em cada área. 100 = média de 1985–2010.', [
    { series: [['EPUMONETARY', 'Política monetária'], ['EPUFISCAL', 'Política orçamental'], ['EPUTAXES', 'Impostos'], ['EPUHEALTHCARE', 'Saúde'], ['EPUNATSEC', 'Segurança nacional'], ['EPUFINREG', 'Regulação financeira'], ['EPUTRADE', 'Comércio externo'], ['EPUSOVDEBT', 'Dívida soberana e câmbios']], format: 'num', log: true },
  ]),
  M('sahm-rule-recession-indicator', 'Regra de Sahm', MBF, 'Recessões', 'Média de 3 meses do desemprego menos o mínimo dos 12 meses anteriores. Acima de 0,5 pontos, historicamente já se estava em recessão.', [
    { series: [['SAHMREALTIME', 'Indicador de Sahm']], format: 'num', hlines: [{ y: 0.5, label: 'Limiar 0,5' }] },
  ]),
  M('rgdp-recession-indicator', 'Indicador de recessão pelo PIB', MBF, 'Recessões', 'Índice de recessão baseado no PIB (Hamilton). Acima de 67%, os dados do PIB indicam recessão.', [
    { series: [['JHGDPBRINDX', 'Indicador']], format: 'pct', hlines: [{ y: 67 }] },
  ]),
  M('composite-leading-indicator', 'Indicador avançado da OECD (EUA)', MBF, 'Recessões', 'Indicador compósito avançado da OECD para os EUA, ajustado em amplitude (100 = tendência de longo prazo).', [
    { series: [['USALOLITOAASTSAM', 'CLI']], format: 'num', hlines: [{ y: 100 }] },
  ]),
  M('national-financial-conditions-index', 'Condições financeiras (NFCI)', MBF, 'Recessões', 'Índice de condições financeiras da Fed de Chicago. Acima de zero: condições mais apertadas do que a média. O ajustado (ANFCI) retira o efeito do ciclo económico.', [
    { series: [['NFCI', 'NFCI'], ['ANFCI', 'NFCI ajustado']], format: 'num', hlines: [{ y: 0 }] },
  ]),
  M('st-louis-fed-financial-stress-index', 'Stress financeiro (Fed de St. Louis)', MBF, 'Recessões', 'Índice semanal de stress financeiro. Zero é o normal; acima de zero, stress acima da média.', [
    { series: [['STLFSI4', 'Stress financeiro']], format: 'num', hlines: [{ y: 0 }] },
  ]),
  M('coincident-economic-activity-index', 'Atividade económica coincidente', MBF, 'Recessões', 'Índice de atividade coincidente da Fed de Filadélfia (emprego, horas, desemprego e salários).', levelAndYoy('USPHCI', 'Índice coincidente', 'num', 1, false)),
  M('economic-policy-uncertainty-index', 'Incerteza da política económica', MBF, 'Recessões', 'Índice de incerteza da política económica dos EUA (Baker, Bloom e Davis), a partir de notícias. Média de 30 dias.', [
    { series: [['USEPUINDXD', 'Incerteza (diária)', 'level', 1, 'muted']], format: 'num', log: true },
  ]),
  M('world-uncertainty-index', 'Índice de incerteza mundial', MBF, 'Recessões', 'Índice de incerteza mundial (Ahir, Bloom e Furceri), trimestral, a partir de relatórios da EIU.', [{ series: [['WUIGLOBALWEIGHTAVG', 'Incerteza mundial']], format: 'num' }]),
  M('equity-market-volatility-tracker', 'Volatilidade do mercado acionista (notícias)', MBF, 'Recessões', 'Equity Market Volatility tracker: mede a volatilidade das ações a partir da frequência de termos em notícias. Comparado com o VIX.', [
    { series: [['EMVOVERALLEMV', 'EMV tracker']], format: 'num' },
    { series: [['VIXCLS', 'VIX']], format: 'num', title: 'VIX' },
  ]),

  // ── Preços ──
  M('consumer-price-index', 'Índice de preços no consumidor (CPI)', PR, 'Índices de preços', 'CPI de todos os itens, ajustado de sazonalidade (1982–84 = 100).', levelAndYoy('CPIAUCSL', 'CPI', 'num')),
  M('core-consumer-price-index', 'CPI subjacente', PR, 'Índices de preços', 'CPI sem alimentação e energia.', levelAndYoy('CPILFESL', 'CPI subjacente', 'num')),
  M('personal-consumption-expenditures', 'Despesa de consumo das famílias (PCE)', PR, 'Índices de preços', 'Despesa de consumo pessoal em dólares correntes, em taxa anualizada.', levelAndYoy('PCE', 'PCE', 'usd', BN)),
  M('core-personal-consumption-expenditures', 'Despesa de consumo subjacente', PR, 'Índices de preços', 'Despesa de consumo pessoal sem alimentação e energia.', levelAndYoy('DPCCRC1M027SBEA', 'PCE subjacente', 'usd', BN)),
  M('pce-price-index', 'Índice de preços PCE', PR, 'Índices de preços', 'Índice de preços da despesa de consumo, a medida de inflação preferida da Fed (2017 = 100).', levelAndYoy('PCEPI', 'PCEPI', 'num')),
  M('core-pce-price-index', 'Índice de preços PCE subjacente', PR, 'Índices de preços', 'PCEPI sem alimentação e energia.', levelAndYoy('PCEPILFE', 'PCEPI subjacente', 'num')),
  M('producer-price-index', 'Preços no produtor (PPI)', PR, 'Preços no produtor', 'PPI de procura final (desde 2009).', levelAndYoy('PPIFIS', 'PPI procura final', 'num')),
  M('producer-price-index-all-commodities', 'PPI de todas as mercadorias', PR, 'Preços no produtor', 'PPI de todas as mercadorias, com histórico desde 1913.', levelAndYoy('PPIACO', 'PPI todas as mercadorias', 'num')),
  M('inflation', 'Inflação anual (CPI)', PR, 'Inflação', 'Variação do CPI face ao mesmo mês do ano anterior. A meta da Fed é 2% (medida pelo PCE).', [{ ...yoyPane('CPIAUCSL', 'Inflação CPI'), hlines: [{ y: 0 }, { y: 2, label: 'Meta 2%' }] }]),
  M('core-inflation', 'Inflação subjacente (CPI)', PR, 'Inflação', 'Variação anual do CPI sem alimentação e energia.', [{ ...yoyPane('CPILFESL', 'Inflação subjacente'), hlines: [{ y: 0 }, { y: 2, label: 'Meta 2%' }] }]),
  M('pce-price-index-inflation-yoy', 'Inflação PCE', PR, 'Inflação', 'Variação anual do índice de preços PCE.', [{ ...yoyPane('PCEPI', 'Inflação PCE'), hlines: [{ y: 0 }, { y: 2, label: 'Meta 2%' }] }]),
  M('core-pce-price-index-inflation-yoy', 'Inflação PCE subjacente', PR, 'Inflação', 'Variação anual do PCEPI sem alimentação e energia — o número que a Fed segue.', [{ ...yoyPane('PCEPILFE', 'Inflação PCE subjacente'), hlines: [{ y: 0 }, { y: 2, label: 'Meta 2%' }] }]),
  M('ppiac-inflation-yoy', 'Inflação no produtor (PPI)', PR, 'Inflação', 'Variação anual do PPI de todas as mercadorias.', [yoyPane('PPIACO', 'Inflação PPI')]),
  M('inflation-per-category', 'Inflação por categoria', PR, 'Inflação', 'Variação anual das principais componentes do CPI.', [
    { series: [['CPIUFDSL', 'Alimentação', 'yoy'], ['CPIENGSL', 'Energia', 'yoy'], ['CUSR0000SAH1', 'Habitação', 'yoy'], ['CUSR0000SACL1E', 'Bens sem alim. e energia', 'yoy'], ['CUSR0000SASLE', 'Serviços sem energia', 'yoy'], ['CPIMEDSL', 'Saúde', 'yoy']], format: 'pct', hlines: [{ y: 0 }] },
  ], { from: '1960-01-01' }),
  M('crude-oil', 'Petróleo (WTI)', PR, 'Matérias-primas', 'Preço spot do petróleo WTI em Cushing.', [{ series: [['DCOILWTICO', 'WTI']], format: 'usd', log: true }]),
  M('eggs', 'Ovos', PR, 'Matérias-primas', 'Preço médio de uma dúzia de ovos grandes nas cidades dos EUA.', [{ series: [['APU0000708111', 'Ovos (dúzia)']], format: 'usd' }]),
  M('dairy-products', 'Lacticínios', PR, 'Matérias-primas', 'Índice de preços no produtor de lacticínios.', levelAndYoy('WPU023', 'PPI lacticínios', 'num')),
  M('meat-products', 'Carne, aves e peixe', PR, 'Matérias-primas', 'Índice de preços no produtor de carne, aves e peixe.', levelAndYoy('WPU0221', 'PPI carne', 'num')),

  // ── Emprego ──
  M('unemployment-level', 'Desempregados', EMP, 'Desemprego', 'Número de pessoas desempregadas.', [{ series: [['UNEMPLOY', 'Desempregados', 'level', K]], format: 'compact', area: true }]),
  M('unemployment-level-by-reason-for-unemployment', 'Desempregados por motivo', EMP, 'Desemprego', 'Desempregados por motivo: perderam o emprego, saíram, regressam ao mercado ou entram pela primeira vez.', [
    { series: [['LNS13023621', 'Perderam o emprego', 'level', K], ['LNS13023705', 'Saíram do emprego', 'level', K], ['LNS13023557', 'Regressam', 'level', K], ['LNS13023569', 'Primeiro emprego', 'level', K]], format: 'compact' },
  ]),
  M('unemployment-rate', 'Taxa de desemprego', EMP, 'Desemprego', 'Taxa de desemprego oficial (U-3).', [{ series: [['UNRATE', 'Desemprego']], format: 'pct' }]),
  M('alternative-unemployment-rate-measures', 'Medidas alternativas de desemprego', EMP, 'Desemprego', 'De U-1 (desemprego de longa duração) a U-6 (inclui desencorajados e subempregados a tempo parcial).', [
    { series: [['U1RATE', 'U-1'], ['U2RATE', 'U-2'], ['UNRATE', 'U-3 (oficial)'], ['U4RATE', 'U-4'], ['U5RATE', 'U-5'], ['U6RATE', 'U-6']], format: 'pct' },
  ], { from: '1994-01-01' }),
  M('people-not-in-labor-force', 'Fora da população ativa', EMP, 'Desemprego', 'Pessoas com 16 ou mais anos que não trabalham nem procuram emprego.', [{ series: [['LNS15000000', 'Fora da população ativa', 'level', K]], format: 'compact' }]),
  M('unemployment-duration', 'Duração do desemprego', EMP, 'Desemprego', 'Semanas desempregado: média e mediana.', [{ series: [['UEMPMEAN', 'Média'], ['UEMPMED', 'Mediana']], format: 'num' }]),
  M('labor-force-participation-rate', 'Taxa de participação', EMP, 'Emprego', 'Percentagem da população com 16 ou mais anos que trabalha ou procura emprego.', [{ series: [['CIVPART', 'Participação']], format: 'pct' }]),
  M('civilian-labor-force-level', 'População ativa', EMP, 'Emprego', 'Pessoas empregadas ou à procura de emprego.', [{ series: [['CLF16OV', 'População ativa', 'level', K]], format: 'compact' }]),
  M('employment-level', 'Empregados', EMP, 'Emprego', 'Número de pessoas empregadas (inquérito às famílias).', levelAndYoy('CE16OV', 'Empregados', 'compact', K, false)),
  M('nonfarm-private-payroll-employment-level', 'Emprego privado não agrícola', EMP, 'Emprego', 'Postos de trabalho no setor privado (inquérito às empresas) e o total não agrícola.', [
    { series: [['PAYEMS', 'Total não agrícola', 'level', K], ['USPRIV', 'Privado', 'level', K]], format: 'compact', height: 3 },
    { series: [['PAYEMS', 'Variação anual (total)', 'diff12', K]], format: 'compact', title: 'Postos criados em 12 meses', height: 2, bars: true, hlines: [{ y: 0 }] },
  ]),
  M('total-temporary-help-services-employees', 'Trabalho temporário', EMP, 'Emprego', 'Trabalhadores em empresas de trabalho temporário — costuma cair antes do resto do emprego.', levelAndYoy('TEMPHELPS', 'Temporários', 'compact', K, false)),
  M('multiple-jobholders', 'Pessoas com mais de um emprego', EMP, 'Emprego', 'Número de pessoas com dois ou mais empregos.', [{ series: [['LNS12026619', 'Mais de um emprego', 'level', K]], format: 'compact' }]),
  M('job-postings-indeed', 'Ofertas de emprego no Indeed', EMP, 'Emprego', 'Índice de anúncios de emprego no Indeed (1 de fevereiro de 2020 = 100).', [{ series: [['IHLIDXUS', 'Ofertas Indeed']], format: 'num', hlines: [{ y: 100 }] }], { recessions: true }),
  M('employment-population-ratio', 'Rácio emprego/população', EMP, 'Emprego', 'Percentagem da população com 16 ou mais anos que está empregada.', [{ series: [['EMRATIO', 'Emprego / população']], format: 'pct' }]),
  M('job-openings', 'Ofertas de emprego (JOLTS)', EMP, 'Ofertas e rotação', 'Vagas por preencher no último dia útil do mês, e o rácio vagas por desempregado.', [
    { series: [['JTSJOL', 'Vagas', 'level', K]], format: 'compact', height: 3 },
  ]),
  M('job-quits-level', 'Demissões voluntárias', EMP, 'Ofertas e rotação', 'Trabalhadores que saíram voluntariamente do emprego em cada mês.', [{ series: [['JTSQUL', 'Saídas voluntárias', 'level', K]], format: 'compact' }]),
  M('job-quits-rate', 'Taxa de saídas voluntárias', EMP, 'Ofertas e rotação', 'Saídas voluntárias em % do emprego. Alta quando os trabalhadores confiam que encontram outro emprego.', [{ series: [['JTSQUR', 'Taxa de saídas']], format: 'pct' }]),
  M('layoffs-and-discharges', 'Despedimentos', EMP, 'Ofertas e rotação', 'Despedimentos e dispensas em cada mês.', [{ series: [['JTSLDL', 'Despedimentos', 'level', K]], format: 'compact' }]),
  M('hires', 'Contratações', EMP, 'Ofertas e rotação', 'Contratações em cada mês.', [{ series: [['JTSHIL', 'Contratações', 'level', K]], format: 'compact' }]),
  M('initial-claims', 'Pedidos iniciais de subsídio de desemprego', EMP, 'Ofertas e rotação', 'Novos pedidos semanais de subsídio de desemprego e a média de 4 semanas.', [
    { series: [['ICSA', 'Semanal', 'level', 1, 'muted'], ['ICSA', 'Média 4 semanas', 'ma4', 1, 's1']], format: 'compact', log: true },
  ]),
  M('continued-claims', 'Pedidos continuados de subsídio', EMP, 'Ofertas e rotação', 'Pessoas que continuam a receber subsídio de desemprego, e a média de 4 semanas.', [
    { series: [['CCSA', 'Semanal', 'level', 1, 'muted'], ['CCSA', 'Média 4 semanas', 'ma4', 1, 's1']], format: 'compact', log: true },
  ]),
  M('population', 'População dos EUA', EMP, 'População', 'População residente, incluindo militares no estrangeiro.', levelAndYoy('POPTHM', 'População', 'compact', K, false)),
  M('michigan-consumer-sentiment-index', 'Confiança dos consumidores (Michigan)', EMP, 'Sentimento', 'Índice de sentimento dos consumidores da Universidade de Michigan (1966 = 100).', [{ series: [['UMCSENT', 'Sentimento']], format: 'num' }]),
  M('manufacturing-confidence-index', 'Confiança na indústria (OECD)', EMP, 'Sentimento', 'Confiança empresarial na indústria dos EUA (OECD, 100 = média). O ISM PMI é proprietário; este é o substituto público. A OECD deixou de o atualizar em 2024.', [
    { series: [['BSCICP03USM665S', 'Confiança industrial']], format: 'num', hlines: [{ y: 100 }] },
  ]),
  M('kc-fed-labor-market-conditions-index-level-indicator', 'Condições do mercado de trabalho (nível)', EMP, 'Índices laborais', 'Índice da Fed de Kansas City a partir de 24 indicadores. Acima de zero: mercado de trabalho mais forte do que a média.', [
    { series: [['FRBKCLMCILA', 'Nível']], format: 'num', hlines: [{ y: 0 }] },
  ]),
  M('kc-fed-labor-market-conditions-index-momentum-indicator', 'Condições do mercado de trabalho (momento)', EMP, 'Índices laborais', 'Componente de momento do índice da Fed de Kansas City: se as condições estão a melhorar ou a piorar.', [
    { series: [['FRBKCLMCIM', 'Momento']], format: 'num', hlines: [{ y: 0 }], bars: true },
  ]),
  M('distribution-of-total-net-worth', 'Distribuição da riqueza', EMP, 'Distribuição do rendimento', 'Parte da riqueza líquida das famílias dos EUA em cada grupo de percentis (Fed, Distributional Financial Accounts).', [
    { series: [['WFRBST01134', 'Top 1%'], ['WFRBSN09161', '90–99%'], ['WFRBSN40188', '50–90%'], ['WFRBSB50215', 'Metade de baixo']], format: 'pct' },
  ], { recessions: false }),
  ...wealthShares('distribution-of-total-assets', 'Distribuição dos ativos', 'ativos totais', ['WFRBST01108', 'WFRBSN09135', 'WFRBSN40162', 'WFRBSB50189']),
  ...wealthShares('distribution-of-total-nonfinancial-assets', 'Distribuição dos ativos não financeiros', 'ativos não financeiros (sobretudo casas e bens duradouros)', ['WFRBST01109', 'WFRBSN09136', 'WFRBSN40163', 'WFRBSB50190']),
  ...wealthShares('distribution-of-real-estate', 'Distribuição do imobiliário', 'imobiliário', ['WFRBST01110', 'WFRBSN09137', 'WFRBSN40164', 'WFRBSB50191']),

  // ── Produção e empresas ──
  M('industrial-production-indices', 'Produção industrial', PROD, 'Índices de produção', 'Índices de produção industrial total, indústria transformadora, minas e eletricidade, gás e água (2017 = 100).', [
    { series: [['INDPRO', 'Total'], ['IPMAN', 'Indústria transformadora'], ['IPMINE', 'Minas'], ['IPUTIL', 'Eletricidade, gás e água']], format: 'num', log: true, height: 3 },
    { series: [['INDPRO', 'Total (var. anual)', 'yoy']], format: 'pct', title: 'Variação anual (total)', height: 2, bars: true, hlines: [{ y: 0 }] },
  ]),
  M('capacity-utilization', 'Utilização da capacidade', PROD, 'Índices de produção', 'Percentagem da capacidade produtiva em uso, total e na indústria transformadora.', [{ series: [['TCU', 'Total'], ['MCUMFN', 'Indústria transformadora']], format: 'pct' }]),
  M('total-business-inventories', 'Inventários das empresas', PROD, 'Atividade empresarial', 'Inventários totais de indústria, grossistas e retalhistas.', levelAndYoy('BUSINV', 'Inventários', 'usd', MN)),
  M('manufacturers-new-orders', 'Novas encomendas à indústria', PROD, 'Atividade empresarial', 'Valor das novas encomendas recebidas pela indústria transformadora.', levelAndYoy('AMTMNO', 'Novas encomendas', 'usd', MN)),
  M('inventories-sales-ratio', 'Rácio inventários/vendas', PROD, 'Atividade empresarial', 'Meses de vendas que os inventários cobrem. Sobe quando as vendas abrandam.', [{ series: [['ISRATIO', 'Inventários / vendas']], format: 'ratio' }]),
  M('total-vehicle-sales', 'Vendas de veículos', PROD, 'Vendas', 'Vendas de veículos ligeiros, em milhões por ano (taxa anualizada).', [{ series: [['TOTALSA', 'Vendas de veículos', 'level', MN]], format: 'compact' }]),
  M('real-manufacturing-and-trade-industries-sales', 'Vendas reais da indústria e comércio', PROD, 'Vendas', 'Vendas reais da indústria e comércio, em dólares de 2017. Um dos indicadores que o NBER usa para datar recessões.', levelAndYoy('CMRMTSPL', 'Vendas reais', 'usd', MN)),
  M('advance-sales-for-retail-and-food-services', 'Vendas a retalho', PROD, 'Vendas', 'Vendas a retalho e restauração (estimativa avançada).', levelAndYoy('RSAFS', 'Vendas a retalho', 'usd', MN)),

  // ── Imobiliário ──
  M('zillow-home-value-index', 'Valor das casas (Zillow)', RE, 'Índices de preços da habitação', 'Valor típico de uma casa nos EUA segundo a Zillow (ZHVI: casas e apartamentos do terço do meio dos preços, ajustado de sazonalidade).', levelAndYoy('zillow.zhvi.us', 'Valor típico de uma casa', 'usd')),
  M('purchase-only-housing-price-index', 'Preço das casas (FHFA)', RE, 'Índices de preços da habitação', 'Índice de preços de casas da FHFA, só compras (jan. 1991 = 100).', levelAndYoy('HPIPONM226S', 'Preço das casas', 'num')),
  M('house-prices-increased-reduced-count', 'Anúncios com preço subido ou descido', RE, 'Oferta de habitação', 'Número de casas à venda cujo preço foi aumentado ou reduzido (Realtor.com).', [
    { series: [['PRIINCCOUUS', 'Preço aumentado'], ['PRIREDCOUUS', 'Preço reduzido']], format: 'compact' },
  ], { from: '2016-07-01' }),
  M('house-listing-prices', 'Preço mediano dos anúncios', RE, 'Oferta de habitação', 'Preço mediano das casas anunciadas (Realtor.com).', [{ series: [['MEDLISPRIUS', 'Preço mediano anunciado']], format: 'usd' }], { from: '2016-07-01' }),
  M('mortgage-rates', 'Taxas de crédito à habitação', RE, 'Crédito', 'Taxa média fixa a 30 e a 15 anos (Freddie Mac).', [{ series: [['MORTGAGE30US', '30 anos'], ['MORTGAGE15US', '15 anos']], format: 'pct' }]),
  M('net-percentage-of-domestic-banks-reporting-stronger-demand-for-real-estate-loans', 'Procura de crédito à habitação', RE, 'Crédito', 'Percentagem líquida de bancos que reportam mais procura de crédito à habitação elegível para as agências federais (Fannie Mae e Freddie Mac), no inquérito trimestral da Fed (SLOOS). Abaixo de zero, mais bancos veem a procura a cair do que a subir.', [
    { series: [['SUBLPDHMDENQ', 'Procura mais forte']], format: 'pct', hlines: [{ y: 0 }], bars: true },
  ]),
  M('delinquency-rate-on-real-estate-secured-loans', 'Incumprimento no crédito à habitação', RE, 'Crédito', 'Percentagem de empréstimos à habitação em atraso nos bancos comerciais.', [{ series: [['DRSREACBS', 'Incumprimento']], format: 'pct' }]),
  M('sales-price-of-houses-sold', 'Preço das casas vendidas', RE, 'Vendas', 'Preço médio e mediano das casas vendidas.', [{ series: [['ASPUS', 'Médio'], ['MSPUS', 'Mediano']], format: 'usd', log: true }]),
  M('sales-price-of-new-houses-sold', 'Preço das casas novas vendidas', RE, 'Vendas', 'Preço mediano das casas novas vendidas.', levelAndYoy('MSPNHSUS', 'Preço mediano (novas)', 'usd')),
  M('new-single-family-homes-sold', 'Casas novas vendidas', RE, 'Vendas', 'Casas unifamiliares novas vendidas (taxa anualizada).', [{ series: [['HSN1F', 'Casas novas vendidas', 'level', K]], format: 'compact' }]),
  M('new-houses-for-sale-sold-ratio', 'Meses de oferta de casas novas', RE, 'Vendas', 'Casas novas à venda a dividir pelas vendas mensais: quantos meses demoraria a vender a oferta atual.', [{ series: [['MSACSR', 'Meses de oferta']], format: 'num' }]),
  M('months-to-sell-new-home', 'Meses para vender uma casa nova', RE, 'Vendas', 'Mediana do número de meses entre a conclusão de uma casa nova e a sua venda.', [{ series: [['MNMFS', 'Meses até à venda']], format: 'num' }]),
  M('housing-units-started', 'Construções iniciadas', RE, 'Construção', 'Novas habitações iniciadas (taxa anualizada).', [{ series: [['HOUST', 'Iniciadas', 'level', K]], format: 'compact' }]),
  M('housing-units-under-construction', 'Habitações em construção', RE, 'Construção', 'Habitações em construção.', [{ series: [['UNDCONTSA', 'Em construção', 'level', K]], format: 'compact' }]),
  M('homeownership-rate', 'Taxa de habitação própria', RE, 'Outros', 'Percentagem de famílias que vivem em casa própria.', [{ series: [['RHORUSQ156N', 'Habitação própria']], format: 'pct' }]),
  M('owners-equity-real-estate-level', 'Capital próprio na habitação', RE, 'Outros', 'Valor das casas das famílias que não está hipotecado (Fed, contas financeiras Z.1).', levelAndYoy('OEHRENWBSHNO', 'Capital próprio', 'usd', MN)),
  M('rental-vacancy-rate', 'Taxa de casas para arrendar vazias', RE, 'Outros', 'Percentagem das casas para arrendamento que estão vagas.', [{ series: [['RRVRUSQ156N', 'Vacância']], format: 'pct' }]),
  M('furniture-home-furnishings-sales', 'Vendas de mobiliário', RE, 'Outros', 'Vendas a retalho de móveis e decoração.', levelAndYoy('RSFHFS', 'Mobiliário', 'usd', MN)),
  M('balance-sheet-of-households', 'Balanço das famílias', RE, 'Outros', 'Ativos, passivos e riqueza líquida das famílias e instituições sem fins lucrativos.', [
    // Z.1 series are in millions of dollars.
    { series: [['TABSHNO', 'Ativos', 'level', MN], ['TNWBSHNO', 'Riqueza líquida', 'level', MN], ['TLBSHNO', 'Passivos', 'level', MN]], format: 'usd', log: true },
  ]),
];
