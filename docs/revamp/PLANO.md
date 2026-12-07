# Converge — plano do revamp

> Estado: fases 1, 2 e 3 implementadas localmente (6 dez 2026), por publicar. Ver §9.
> Fonte da análise: páginas públicas de intothecryptoverse.com e o JavaScript público da página de login (sem conta; não entrámos na app autenticada).
> Catálogo completo, métrica a métrica: [`catalogo-metricas.tsv`](catalogo-metricas.tsv).

## 0. Em resumo

A app passa a ter **duas partes, e só duas**:

1. **Portfolio** — as tuas exchanges ligadas, holdings, valor, alocação, P&L e histórico. Simplificado.
2. **Métricas** — a cobertura do Into The Cryptoverse (ITC), calculada por nós: 364 gráficos em 14 categorias, 7 dashboards e 9 ferramentas.

Tudo o resto sai: feed, leaderboard, follow, blog, reviews, admin, share, journal, comparador, news, futuros, impostos e o DCA antigo.

Quanto aos dados das 364 métricas:

| Estado | Nº | Significado |
|---|---:|---|
| ✅ grátis | 152 | Fonte pública, histórico completo, sem chave |
| 🔑 grátis c/ chave | 158 | Grátis mas exige registo (quase tudo FRED; também Etherscan) |
| 💶 barato | 9 | BGeometrics, cerca de 8 $/mês (RHODL, SOPR, CDD, Supply in Profit, Terminal Price…) |
| 🟡 parcial/aprox. | 12 | Dá para fazer, mas com aproximação (TOTAL mcap, NVT só BTC, EPS sem forward, Google Trends) |
| ⏳ a partir de agora | 7 | Só há valor atual; o histórico vai sendo acumulado por nós (OI, long/short, YouTube, ranking app) |
| ❌ pago/indisponível | 26 | Precisa de Glassnode/CryptoQuant/Santiment/X API (HODL waves, whale ratio, social volume…) |

Com uma chave FRED (grátis) e cerca de 8 $/mês de BGeometrics ficam **319 de 364 (88%) com histórico completo**. Com aproximações e acumulação chegam a 338 (93%).

---

## 1. O que o ITC tem

### 1.1 Gráficos (364), por categoria

| Universo | Categoria | Nº | ✅ | 🔑 | 💶 | 🟡 | ⏳ | ❌ |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Macro | National Income & Product | 29 | 4 | 25 | | | | |
| Macro | Money, Banking & Finance | 44 | 7 | 37 | | | | |
| Macro | Prices | 21 | 1 | 20 | | | | |
| Macro | People, Employment & Labor | 43 | 1 | 42 | | | | |
| Macro | Production & Business | 8 | | 8 | | | | |
| Macro | Real Estate | 19 | 1 | 18 | | | | |
| Macro/TradFi | Politics | 30 | 27 | 3 | | | | |
| TradFi | Fundamentals | 16 | 14 | | | 2 | | |
| TradFi | S&P Statistics | 16 | 14 | 2 | | | | |
| Crypto (+3 TradFi) | Price Metric | 67 | 62 | 1 | | 4 | | |
| Crypto | On-Chain | 52 | 19 | 2 | 9 | 5 | | 17 |
| Crypto | Derivatives | 4 | | | | | 4 | |
| Crypto | Social Media | 12 | 1 | | | 1 | 3 | 7 |
| Crypto | NFT | 3 | 1 | | | | | 2 |

Vários gráficos de preço (ROI, médias móveis, RSI, risco…) existem para todos os ativos, em crypto e TradFi. Por isso, cada um é um gráfico × N ativos.

### 1.2 Dashboards

| Dashboard | O que mostra | Como se calcula (ver §4) | Dados |
|---|---|---|---|
| Crypto Indicator Risk | Risco 0–1 por indicador, por categoria (Price / On-Chain / Social) e um Summary | Média simples de indicadores normalizados | ✅ + 💶 |
| Macro Recession Risk | Probabilidade de recessão, por categoria e agregada | Gaussianas recessão/expansão sobre 17 séries FRED + 3 spreads ICE BofA | 🔑 |
| Macro Liquidity Risk | Risco de liquidez 0–1 | Fator comum (estilo PCA) de EFFR, DGS2, DXY, ΔWALCL, ΔM2 → SMA 6m → percentil | 🔑 |
| TradFi Indicator Risk | Risco de índices, ações e metais | Bandas log + Google Trends (metais) | ✅ / 🟡 |
| Whale | Grandes transações e posições | Santiment, CryptoQuant, CoinGlass, Hyperliquid | ❌ exceto Hyperliquid (✅ API pública) |
| Crypto Screener | TOTAL, TOTAL6, OTHERS, TOTALSTABLE, TOTALDEFI | Somas de market caps | 🟡 (soma de 135 ativos CM + DefiLlama) |
| Home | Resumo dos anteriores | — | — |

### 1.3 Ferramentas

| Ferramenta | Descrição | Dados |
|---|---|---|
| DCA (simples e dinâmico) | Simula DCA; a versão dinâmica multiplica a compra pelo risco (linear 1+d, exponencial 2^d, com piso na banda) | ✅ |
| Exit strategies | Vende por bandas de risco 0.4–1.0, 6 perfis, venda constante, linear ou exponencial | ✅ |
| Modern Portfolio Theory | Fronteira eficiente com 15 000 carteiras aleatórias | ✅ |
| Weighted portfolio risk | Risco ponderado pelo valor das holdings — **ligamos ao portfolio real** | ✅ |
| Political market regimes | Retornos do S&P por regime político desde 1928 | ✅ |
| Investment backtest | Backtest buy & hold / DCA de cestos | ✅ |
| Metric analyzer | Cruzamentos de médias móveis em qualquer série | ✅ |
| Workbench | Fórmulas sobre séries (m1, f1, …) | ✅ |
| Data catalog | Lista pesquisável de todas as séries | ✅ |

Outras páginas do ITC: páginas por ativo, Bitcoin supply, TradFi (índices, concentração, setores, ações, ETFs, fluxos de ETFs, metais), crypto treasuries e calendário macro.
- ETF flows: Farside dá 403 e SoSoValue/CoinGlass exigem chave → 🟡 ou ⏳.
- Treasuries: CoinGecko `public_treasury` dá só o valor atual → ⏳.
- Calendário macro: TradingEconomics é pago; as datas de divulgação do FRED são grátis e bastam para um calendário dos EUA → 🔑.

Feed, estudos, vídeos e relatórios são conteúdo editorial e ficam fora do âmbito.

---

## 2. Fontes de dados (testadas ao vivo)

| Fonte | Custo | Usado para | Limites |
|---|---|---|---|
| **Coin Metrics Community API** | Grátis, sem chave | Preço BTC desde 2010, mcap de 135 ativos, MVRV, emissão, fees, hash rate, endereços ativos, transações, saldos e fluxos de exchanges | 31 métricas BTC/ETH; o resto (CapRealUSD direto, SOPR, CDD, UTXO por idade) é pro |
| **FRED API** | Grátis com chave | Quase todo o macro (~700 séries, incluindo as dos estados) | 120 pedidos/min |
| **Yahoo chart API** | Grátis, não oficial | S&P 500, índices, ações, ETFs, ouro, prata, DXY | Pode mudar sem aviso; ter fallback |
| **Shiller ie_data.xls** | Grátis | CAPE, P/E, dividendos e lucros reais desde 1871 | Mensal |
| **SEC EDGAR companyfacts** | Grátis (User-Agent genérico) | Fundamentals das empresas dos EUA | 10 pedidos/s |
| **World Bank / IMF / OECD / BIS** | Grátis | Mapas globais, CLI, taxas de juro globais | Anual ou mensal |
| **policyuncertainty.com** | Grátis (CSV) | EPU, WUI, EMV | — |
| **alternative.me** | Grátis | Fear & Greed (histórico completo) | — |
| **DefiLlama** | Grátis | Supply de stablecoins desde 2017 (SSR, TOTALSTABLE) | — |
| **Wikimedia pageviews** | Grátis | Wikipedia BTC e NFT desde 2015 | — |
| **blockchain.com charts / mempool.space** | Grátis | Volume on-chain BTC, blocos, receita de mineiros | Só BTC |
| **Binance / Bybit / OKX / Deribit** | Grátis | Klines, OI, long/short, OI de opções | Cerca de 30 dias de histórico → acumular |
| **Etherscan / ultrasound.money** | Grátis c/ chave | Gas, ETH queimado | — |
| **YouTube Data API** | Grátis c/ chave | Subscritores e views | Só valor atual → acumular |
| **Apple iTunes RSS** | Grátis | Ranking da app Coinbase | Só atual → acumular |
| **Zillow Research** | Grátis (CSV) | ZHVI | — |
| **BGeometrics** (`bitcoin-data.com`) | Cerca de 8 $/mês (o grátis dá 4 anos e 15 pedidos/dia) | RHODL, Supply in Profit, SOPR, CDD, Terminal Price, NUPL e realized price (verificação) | `hodl-waves` deu 404 |
| CoinGecko demo | Grátis c/ chave | Mercados atuais, heatmap, treasuries | Histórico só 365 dias; global histórico é pago |
| Google Trends | Não oficial | `google-trends-bitcoin`, social TradFi dos metais | API oficial em alpha, só por convite |
| ❌ Glassnode / CryptoQuant / Santiment / CoinGlass / X API | 30 a centenas de $/mês | HODL waves, UTXO, whale ratio, MOMR, social volume, seguidores no X | Fora do plano base |

Referências: [BGeometrics free features](https://portal.bgeometrics.com/bguser/free-features.html), [Google Trends API (alpha)](https://developers.google.com/search/blog/2025/07/trends-api), [CoinGecko demo market_chart](https://docs.coingecko.com/demo/reference/coins-id-market-chart), [SoSoValue ETF API](https://sosovalue.gitbook.io/soso-value-api-doc/api-document/get-etf-historical-inflow-chart).

**Alternativa futura para o ❌ on-chain:** um nó Bitcoin Core próprio com um indexador de UTXOs (por exemplo um script sobre `dumptxoutset`) daria HODL waves, UTXO por idade e saldo, supply revived e realized cap exato. Custo: uma VPS com cerca de 1 TB de SSD (cerca de 20–40 €/mês) e bastante trabalho. Fica para a fase 6.

---

## 3. Review da app: o que fica e o que sai

### 3.1 Backend (`backend/src`)

| Módulo | Decisão | Porquê |
|---|---|---|
| `auth` (Better Auth, 2FA, Google, delete-account, onboarding) | **Fica** | Necessário |
| `exchanges` (CCXT, encriptação AES-GCM) | **Fica** | É a base do portfolio |
| `sync` (cron de 8 em 8 h, BullMQ opcional) | **Fica** | Idem |
| `portfolio` | **Fica**, menos `share` | Holdings, P&L e snapshots |
| `trades` | **Fica** (só API) | Custo médio e P&L por ativo; sem páginas Spot/Futuros próprias |
| `prices` (proxy de klines Binance) | **Fica, absorvido** pelo novo `market-data` | — |
| `prisma`, `common` | **Fica** | — |
| `feed`, `follow`, `leaderboard` | **Sai** | Social; fora do âmbito |
| `blog`, `reviews`, `admin` | **Sai** | Conteúdo e moderação; o admin só servia blog e reviews |
| `transfers` | **Sai** | Deteção de transferências entre exchanges; sem uso no portfolio simplificado |
| `taxes` (relatório IRS + Resend) | **Sai** | É a única remoção que perde valor real. Fica no histórico do git (commit `0583ff8`) se quiseres voltar a ela |

### 3.2 Frontend (`frontend/app`)

| Página | Decisão |
|---|---|
| `/` (landing) | **Reescrever**: portfolio + métricas |
| `/sign-in`, `/sign-up`, `/privacy`, `/terms` | Fica |
| `/dashboard/portfolio`, `/dashboard/portfolio/[asset]` | **Fica, simplificado**: valor, alocação, P&L, histórico. A página do ativo ganha as métricas do ativo (risco, ROI, MAs) |
| `/dashboard/integrations` (+ `add`) | Fica, renomeado **Exchanges** |
| `/dashboard/exchanges` | Sai (duplica integrations) |
| `/dashboard/settings` | Fica, simplificado (conta, 2FA, moeda, tema, apagar conta) |
| `/dashboard/{analytics, history, futures, taxes, dca, compare, journal, news, feed, leaderboard, blog}` | **Sai** |
| `/dashboard/assets` | Sai (pasta vazia) |
| `/admin`, `/blog`, `/share/[token]` | **Sai** |
| `app/api/[[...path]]` (proxy para a API) | Fica |

Componentes e libs:
- **Saem:** `TradingAnalytics`, `TradeHistoryView`, `PerformanceChart`, `PremiumChart`, `lib/pdf-export`, `lib/fifo` (o P&L passa a ser calculado no backend), `lib/integrations` (lista de integrações "em breve"), `use-feed`, `use-leaderboard`, `use-trades`, `use-asset-stats`. Também saem os itens de navegação respetivos no `AppSidebar`, `CommandMenu` e `Breadcrumbs`.
- **Ficam:** `components/ui/*`, `components/charts/*` (base D3), `ExchangeAccounts`, `TwoFactorSetup`, `Onboarding`, `PortfolioOverview`, `AssetIcon`, `CurrencySelector`, `ThemeToggle`, `lib/price-service` (preço ao vivo).

### 3.3 Base de dados (Prisma)

- **Ficam:** `User`, `Session`, `Account`, `Verification`, `TwoFactor`, `ExchangeAccount`, `Balance`, `Trade`, `DelistedSymbol`, `PortfolioSnapshot`, `SyncLog`.
- **Saem (migração `DROP`):** `Post`, `PostTrade`, `PostLike`, `PostComment`, `Follow`, `BlogPost`, `Review`, `UserProfile`.
- **Entram:** `Series`, `SeriesChunk`, `IngestRun` e `MetricSnapshot` (ver §5).

> ⚠️ O `DROP` das tabelas sociais apaga posts e comentários na base de produção quando a migração correr no deploy. Faço um dump (`pg_dump` só dessas tabelas) para `docs/revamp/backup/` antes, se quiseres guardar.

---

## 4. Metodologia de cálculo

### 4.1 Risco (0–1) de um indicador — o método do ITC

Para cada indicador *x(t)* definimos duas bandas, *L(t)* e *U(t)*, e calculamos:

```
risk(t) = clamp( (log x − log L) / (log U − log L), 0, 1 )
```

As bandas são funções do tempo, ajustadas a pontos de referência (fundos e topos de ciclo): `constant`, `linear`, `logarithmicRegression`, `inverseLogarithmicRegression` ou `exponential`. Os "diminishing tops" usam `inverseLogarithmicRegression` sobre os topos de 2011, 2013, 2017, 2021 e 2025. A calibração é nossa, documentada por indicador em `backend/src/metrics/definitions/*.ts`.

| Indicador | Peso | Bandas |
|---|---|---|
| Total crypto mcap vs trendline | 1 | Regressão log superior/inferior |
| Log regression (BTC) | 1 | Idem |
| Running ROI | 0 | Retornos decrescentes |
| Cowen Corridor | 1 | Múltiplos da SMA de 20 semanas |
| Fear & Greed | 1 | SMA 90 dias entre o mínimo e o máximo históricos |
| RHODL | 0 | Média dos topos / média dos fundos |
| Supply in Profit | 0 | SMA 7 dias; 45% → 0, 100% → 1 |
| Puell | 1 | SMA 7 dias, topos decrescentes |
| MVRV | 1 | Topos decrescentes |
| MVRV-Z | 1 | Mínimo → máximo históricos |
| Transaction fees | 1 | SMA 7 dias, 1 no máximo de 2017 |
| Terminal Price | 1 | 0 = balanced price, 1 = terminal price |
| MCTC / mCTC | 1 | — (mCTC fica de fora: ❌) |
| YouTube / X / Wikipedia | 1 / 1 / 0 | SMA 20 / SMA 7 / EMA 14 |

**Categorias:** a média simples dos indicadores com peso 1. Price só publica com 6 ou mais indicadores com valor; Social com 4 ou mais.
**Summary:** a média de Price, On-Chain e Social.

Com X e Social ❌, a categoria Social vai ter poucos indicadores (Wikipedia, YouTube, Google Trends, ranking da app). Proposta: baixar o mínimo para 2 e dizê-lo na UI.

### 4.2 Risco de preço por ativo (`risk`, `risk-colorcoded`, `risk-time`, `risk-levels`)

O modelo do ITC é proprietário, por isso usamos o nosso:
- **BTC:** regressão log-log do preço contra os dias desde o génesis. A banda inferior passa pelos fundos de ciclo; a superior pelos topos, com retornos decrescentes. O risco aplica a fórmula de §4.1.
- **Altcoins:** a mesma ideia sobre o histórico próprio, mais o par contra BTC.
- **TradFi:** regressão log-linear.

Validação: o risco tem de bater ≥ 0.9 nos topos de 2013, 2017 e 2021 e ≤ 0.1 nos fundos. Ficam testes unitários com estes pontos.

### 4.3 Macro Recession Risk

- **Séries:**
  - Employment: PAYEMS, UNRATE, ICSA, CCSA, AWHMAN, …
  - National Income & Product: GDPC1, W875RX1, …
  - Production & Business: INDPRO, CMRMTSPL, …
  - Interest Rates: T10Y3M, T10Y2Y; peso 0.2.
  - Real GNP e Real GNI entram com peso 0.
- **Transformação:** taxa de variação a 3 meses (mensais), 13 semanas (claims) ou 1 trimestre (PIB). Os spreads entram em nível.
- **Modelo:** para cada série ajustamos duas gaussianas desde 1947, uma nos períodos USREC = 1 e outra em USREC = 0. Com um prior pela duração média dos regimes, a probabilidade posterior de recessão é P(rec | x). Antes do ajuste, os valores são cortados a ±2σ; depois, normalizados min-max pela história da série.
- **Agregação:** a média ponderada por categoria dá o Summary. Os 3 spreads ICE BofA (BAMLH0A0HYM2, …) aparecem num cartão à parte, fora do Summary.

### 4.4 Macro Liquidity Risk

- **Séries:**
  - EFFR, DGS2.
  - DXY; se faltar, DTWEXBGS.
  - −ΔWALCL m/m e −ΔM2 m/m.
- **Cálculo:** desde jan 2003 → z-score por série → 1.ª componente principal (sinal escolhido para que mais aperto dê mais risco) → SMA 6 meses → percentil contra a própria história. O resultado é 0–1.

### 4.5 Ferramentas

- **DCA dinâmico:**
  - `mult = 1 + d` (linear) ou `2^d` (exponencial), com `d` = distância à banda de risco (com piso).
  - Compra = base × mult quando o risco está abaixo do limiar.
- **Exit strategy:**
  - Bandas 0.4, 0.5, …, 1.0.
  - Por banda: % a vender, segundo o perfil (constante, linear ou exponencial).
  - Mostra o resultado histórico.
- **MPT:**
  - 15 000 pesos aleatórios (Dirichlet) sobre retornos diários.
  - Mostra a fronteira, o máximo Sharpe e a mínima variância. Os ativos são à escolha; o ITC fixa 8.
- **Weighted risk:** Σ (valor_i × risk_i) / Σ valor_i, sobre as **tuas holdings reais**.
- **Fórmulas on-chain:**
  - MVRV-Z = (mcap − rcap) / std(mcap) + 2.
  - Puell = IssTotUSD / SMA365(IssTotUSD).
  - RHODL = (≤1 d + 1 d–1 sem) / (12–18 m + 18 m–2 a) × dias desde o génesis.
  - MCTC = mcap / Σ(receita de mineiros).
  - NUPL = 1 − 1/MVRV.
  - S2F = supply / emissão anual.

---

## 5. Arquitetura

```
fontes externas ──► backend/src/market-data/connectors/*   (1 conector por fonte: fred, coinmetrics, yahoo, …)
                         │   cron diário/horário, retries, rate-limit, IngestRun log
                         ▼
                    Postgres: Series + SeriesChunk          (dados brutos)
                         │
                    backend/src/metrics/definitions/*       (registry: inputs → compute() → risk config)
                         │   cálculo diário → MetricSnapshot (último valor + risco, para dashboards)
                         ▼
                    GET /api/series/:id, /api/metrics/:slug, /api/dashboards/:id
                         ▼
frontend: /metrics (índice + pesquisa) · /metrics/[slug] · /dashboards/* · /tools/* · /portfolio
```

**Armazenamento:**
- Os gráficos leem sempre a série inteira. Por isso, em vez de uma linha por ponto, guardamos **um chunk por série e por ano**: `SeriesChunk(seriesId, year, dates int[], values float8[])`.
- Estimativa: cerca de 3 000 séries (incluindo ~200 cripto × preço/mcap e ~700 FRED) × cerca de 15 anos = cerca de 45 000 linhas, cerca de 150–300 MB. Uma linha por ponto seriam ~3 M linhas e mais de 1 GB com índices, o que importa no Neon.
- As métricas derivadas baratas (MAs, RSI, ROI) calculam-se a pedido e ficam em cache (Redis, se existir, ou memória). Só risco, modelos e dashboards são persistidos.

**Registry:**
- Cada métrica é um objeto TypeScript `{ slug, title, category, universes, inputs: SeriesRef[], params, compute(inputs, params) => Series[], risk?: RiskConfig, chart: ChartSpec }`.
- O frontend gera o índice, os filtros e a página `/metrics/[slug]` a partir do mesmo registry, exposto por `/api/metrics`. Não há uma página por métrica.

**Gráfico:**
- Um único componente `TimeSeriesChart`, com D3 em canvas para muitos pontos.
- Suporta escala log ou linear, eixo duplo, bandas, cor por risco, overlays, zoom e brush, seletor de ativo e de intervalo, e exportação CSV/PNG.
- Componentes extra:
  - heatmap (mensal, quarterly e Benford);
  - mapa mundial e mapa dos EUA (topojson);
  - barras e distribuições.

**Cron e custos de computação:**
- A ingestão corre no backend que já existe no Railway: diária para quase tudo, horária para os derivados (para acumular).
- Corre sem novo serviço. O primeiro backfill corre **localmente** contra a base, para não pagar builds nem tempo de CPU no Railway.

---

## 6. Fases

| Fase | Conteúdo | Resultado visível |
|---|---|---|
| **1. Limpeza** | Apagar o que está em §3. Migração `DROP` das tabelas sociais. Sidebar nova (Portfolio · Métricas · Dashboards · Ferramentas · Definições). Landing reescrita | A app só tem o portfolio, mais limpo |
| **2. Data layer** | `market-data` com `Series`/`SeriesChunk`/`IngestRun` e conectores Coin Metrics, Binance, alternative.me, DefiLlama, Wikimedia, blockchain.com, Yahoo, Shiller e FRED. Backfill local | Séries na BD |
| **3. Métricas crypto** | Registry + `TimeSeriesChart` + `/metrics`. As cerca de 85 métricas crypto ✅, mais o risco BTC/alts e o Crypto Indicator Risk dashboard | Primeiro bloco grande visível |
| **4. Macro + TradFi** | ~180 métricas FRED, mapas, Recession e Liquidity dashboards, S&P statistics, Politics, Fundamentals (EDGAR), TradFi risk | Macro completo |
| **5. Ferramentas + portfolio** | DCA dinâmico, exit strategies, MPT, backtest, weighted risk sobre as holdings reais, risco na página de cada ativo | Integração portfolio ↔ métricas |
| **6. Extras** | BGeometrics (💶), acumulação ⏳ (OI, long/short, YouTube, ranking), metric analyzer, workbench, data catalog. Depois, opcional: nó BTC próprio para o ❌ on-chain | ~93% de cobertura |

Cada fase é testada localmente e só vai para `dev` quando pedires. Um push por fase, no máximo.

---

## 7. Custos

| Item | Custo | Necessário para |
|---|---|---|
| Chave FRED | 0 € (registo) | Todo o macro (158 métricas) |
| Chave Etherscan, YouTube Data API | 0 € | Gas/burn, YouTube |
| BGeometrics Advanced | ~8 $/mês | 9 métricas on-chain (RHODL, SOPR, CDD, Supply in Profit, Terminal Price…) |
| Neon | Provavelmente o plano atual chega (~300 MB) | — |
| Opcional: CoinGlass / SoSoValue | 30–80 $/mês | Histórico longo de OI e fluxos de ETFs |
| Opcional: nó BTC + indexador | 20–40 €/mês de VPS | HODL waves, UTXO, supply revived |
| Não recomendado: Glassnode / CryptoQuant / Santiment | 30–800 $/mês | O resto do ❌ |

## 8. Decisões em aberto

1. **Impostos:** apagar (proposta) ou manter como extra escondido?
2. **Backup das tabelas sociais** antes do `DROP`: sim ou não?
3. **BGeometrics (~8 $/mês):** avançar na fase 6 ou ficar sem essas 9 métricas?
4. **Chave FRED:** cria-a em fred.stlouisfed.org → API Keys e põe-a no `.env` como `FRED_API_KEY`. Não posso criar contas por ti.

---

## 9. Progresso

### Fase 1 — limpeza ✅ (local)
Concluída tal como descrita em §3. Migração `20261206200000_remove_social_blog_reviews`.

### Fase 2 — camada de dados ✅ (local)
- Código em `backend/src/market-data/`:
  - `connectors/`: um conector por fonte.
  - `registry.ts`: o que se ingere.
  - `series.store.ts`: chunks por ano.
  - `ingest.service.ts`: corrida, cron e log.
  - `cli.ts`: o comando `npm run ingest`.
- Migração `20261206210000_market_data`.
- Fontes ligadas: Coin Metrics (on-chain BTC/ETH, 62 preços, 133 market caps), Yahoo (10 índices e matérias-primas), blockchain.com (6), alternative.me, DefiLlama, Wikimedia (5), Binance futures (BTC/ETH/SOL), Deribit (BTC/ETH) e FRED (38 séries, só com `FRED_API_KEY`).
- Backfill testado numa base local (`prisma dev`):
  - 32 jobs sem erros, 266 séries e ~818 mil pontos em **~10 MB**. A estimativa de §5 (150–300 MB) era muito pessimista.
  - A corrida incremental leva ~9 s.
- O cron diário (06:20 UTC) só corre com `NODE_ENV=production` ou `MARKET_DATA_CRON=true`.
- Leitura: `GET /api/market-data/series` e `GET /api/market-data/series/:id`, com autenticação.

**Descobertas que mudam o plano**
- **O market cap da Coin Metrics Community não inclui SOL, TON, AVAX (C-chain), TRX e outras grandes.** A soma dos seus 135 ativos subestima o TOTAL. Para a fase 3 há duas opções:
  - reconstruir o mcap de cada moeda grande com preço CM × supply de outra fonte;
  - acumular o `global` do CoinGecko a partir de agora e calibrar a soma contra ele.
- O **Shiller** (`ie_data.xls`) passa para a fase 4. É um `.xls` binário e precisa de um parser, o que não compensa antes de haver gráficos do S&P.
- Binance futures e Deribit só começam a acumular histórico quando o cron correr em produção. Quanto mais cedo for publicado, mais histórico teremos.

### Fase 3 — métricas crypto ✅ (local)
- Código em `backend/src/metrics/`:
  - `lib/`: séries temporais, indicadores, regressão, ciclos e risco.
  - `models.ts`: risco de preço (BTC e alts) e os 13 indicadores do dashboard de risco.
  - `definitions/`: as métricas, uma `MetricDef` cada, com o slug do ITC.
  - `metrics.service.ts`: cache de 15 min.
  - `GET /api/metrics`, `GET /api/metrics/:slug?asset=` e `GET /api/metrics/dashboards/crypto-risk`.
- **62 métricas**: risco (4), regressão logarítmica (4), ROI (10), médias móveis (6), análise técnica (3), amplitude de mercado (2), outras de preço e sentimento (7), on-chain (23) e derivados (3). Quase todas calculam em menos de 50 ms com os dados locais; "Risco atual de cada moeda" lê 58 séries e é a mais lenta na primeira vez.
- Frontend:
  - `/dashboard/metrics`: índice dos 364 gráficos do catálogo; os que existem são clicáveis e os outros mostram o estado.
  - `/dashboard/metrics/[slug]`: o gráfico, com seletor de ativo.
  - `/dashboard/risk`: o dashboard.
  - Todos os gráficos usam os mesmos componentes D3 em `frontend/components/metrics/`:
    - painéis empilhados com o mesmo eixo de tempo (nunca dois eixos y);
    - tooltip com cruz, legenda que liga e desliga séries, intervalos 1A/4A/Tudo;
    - risco pintado na escala azul ↔ cinzento ↔ vermelho.
  - A paleta categórica passa no validador nas superfícies clara e escura da app.
- Validação do risco agregado contra os ciclos passados:

| Momento | Agregado |
|---|---|
| Topo de 2013 | 0,95 |
| Topo de 2017 | 0,99 |
| Topo de 2021 | 0,74 |
| Topo de 2025 | 0,72 |
| Fundos (2011, 2015, 2018, 2022) | 0,04–0,14 |

  Os topos de 2021 e 2025 ficam abaixo de 0,8 porque cada ciclo sobe menos e o Pi Cycle não cruzou no topo de novembro de 2021.
- Ajustes ao método de §4:
  - As **comissões** passaram a não contar para a média. Desde 2023 deixaram de acompanhar os ciclos: os fundos de 2018 e 2022 davam 0,4–0,7.
  - O **MVRV Z-Score** usa uma reta pelos topos de ciclo em vez do máximo histórico. Com o máximo, o pico de 2011 achatava tudo o que veio depois.
- Testes: 78 novos (helpers, indicadores, risco, agregação, e cada uma das 62 métricas corrida sobre dados sintéticos), 101 no total.

**Ainda não feito na fase 3**
- O que depende do TOTAL do mercado (`market-cap-logarithmic-regression`, `dominance`, `altcoin-market-capitalizations`, `heatmap`), pelas razões da fase 2.
- Compressão das respostas. Cada métrica tem 100–400 KB de JSON; no Railway convém confirmar que o proxy do Next as comprime.


### Arquitetura do backend: hexagonal + Kafka ✅ (local)
Descrita em [`docs/architecture.md`](../architecture.md). Em resumo:
- **Os caminhos citados nas fases 2 e 3 mudaram.** O código está agora em `backend/src/modules/<contexto>/{domain, application/ports, infrastructure, presentation/http}`, mais o `backend/src/shared/`. Por exemplo:
  - `market-data/registry.ts` passou a `modules/market-data/infrastructure/sources/job-catalog.ts`;
  - `metrics/definitions/` passou a `modules/metrics/domain/definitions/`.
- Os nomes estão em inglês. Nenhuma função passa das ~25 linhas (a maior tinha 307).
- **Processos:** separados por `PROCESS_ROLES` (`api`, `scheduler`, `ingest-worker`, `metrics-worker`).
  - Os jobs de ingestão vão pelo Kafka (`market-data.ingest-requests`, 12 partições, chave = fonte). Quando a corrida fecha, o metrics-worker muda a versão dos dados e aquece a cache.
  - Sem `KAFKA_BROKERS`, um bus em memória faz o mesmo num só processo.
- **Cache das métricas:** em dois níveis, LRU em processo e depois Redis, com a chave a incluir a versão dos dados. O Redis está em `noeviction` por causa do BullMQ.
- **Infraestrutura local:** `docker compose up -d` levanta Postgres :5434, Redis :6379 e Kafka :9092.
- **Verificação:**
  - golden master da API antes e depois, com 27 de 28 respostas idênticas. A diferença é uma correção: o custo médio do ativo passou a somar as trades por ordem de data;
  - corrida completa pelo Kafka com 2 ingest-workers: 227/227 jobs ok, cache aquecida (62 métricas);
  - 146 testes.

### Fase 4 — macro + TradFi ✅ (local; falta só EDGAR)
- **Total: 275 métricas registadas** (eram 62).
- **Macro: 164 dos 164 gráficos do catálogo.**
  - Séries FRED em `modules/metrics/domain/definitions/macro.ts`, com as recessões NBER sombreadas. Curvas de rendimentos nominal e real (TIPS).
  - **Por estado (15):** desemprego, regra de Sahm e pedidos de subsídio (iniciais e continuados) dos 50 estados e DC — gráfico por estado com seletor, contagens de estados e mapas. 204 séries FRED (`{UF}UR`, `ICLAIMS`, `CCLAIMS`, `POP`), tabela em `market-data/domain/us-states.ts`.
  - **Mundo (7):** mapas de crescimento, inflação, desemprego e dívida pública (FMI, World Economic Outlook) e de taxas de juro dos bancos centrais (BIS; os países do euro levam a taxa do BCE), mais PIB mundial e per capita.
  - Outros: dias entre inversão/desinversão da curva e recessão (episódios de inversão: ≥ 5 dias abaixo de zero, juntos se a < 6 meses), estatísticas das recessões desde 1948, fases do ciclo pelo indicador avançado da OCDE, incerteza política por tema, contribuições para o CPI (pesos do BLS de dez. 2024), distribuição da riqueza por classe de ativos, Zillow (ZHVI), procura de crédito à habitação e meses para vender uma casa nova.
- **Novas fontes:** FMI DataMapper (`imf`, 6 indicadores, ~1 200 séries), BIS policy rates (`bis`, 49 economias) e Zillow (`zillow`). Conectores em `market-data/infrastructure/sources/`.
- **Novo tipo de gráfico `map`:** coroplético dos estados (FIPS) ou do mundo (ISO numérico), escala sequencial ou divergente, legenda, tooltip e tabela. `MapChart.tsx` com d3-geo + topojson (`us-atlas`, `world-atlas`); nomes dos países em PT via `i18n-iso-countries`.
- **TradFi:**
  - Os 14 gráficos de preço que o catálogo marca como crypto + TradFi (ROI, médias móveis, RSI, MACD, Bollinger, quedas…) aceitam os 23 ativos Yahoo. O seletor está agrupado em Crypto e TradFi.
  - Os fechos Yahoo repetem-se nos fins de semana e feriados, para as janelas em dias (MA de 200 dias, ROI a 365 dias) quererem dizer o mesmo que em crypto.
  - `risk-tradfi`, `risk-colorcoded-tradfi` e `risk-time-tradfi` usam bandas log-lineares (§4.2).
- **Estatísticas do S&P 500 (16/16), a partir do Shiller:**
  - dividend e earnings yield, P/E, CAPE, CAPE de retorno total e excess CAPE yield;
  - valores reais e retorno total real;
  - risco e tempo em cada banda;
  - mercados em alta e em baixa;
  - S&P depois das inversões da curva.
- **Política (30/30):**
  - Tabelas estáticas de presidentes (desde 1869) e de controlo da Câmara e do Senado (desde 1871), em `domain/politics.ts`; estudos de eventos em `domain/political-events.ts`.
  - Regimes: retorno, distribuição, Sharpe, excesso face à média, retorno vs volatilidade, z-scores, peso na amostra, "sleeves" (investir só com um partido) e retornos seguintes por partido e por mudança do controlo geral.
  - Ciclos: ano do mandato, mandatos, tomada de posse (com média), mudança de partido na Casa Branca, Sharpe por presidência e por regime, z-scores por ano do mandato.
  - Congresso: heatmap Câmara × Senado, distribuições e retornos depois de mudar a maioria.
  - Contexto macro: emprego, juros, crescimento e inflação por regime; retornos seguintes por condição macro × partido.
  - Recessões: por ano e por mês do mandato, duração vs queda, recuperação.
- **Dashboards:**
  - **Risco de recessão** (§4.3) em `/dashboard/recession`: 11 séries em 4 categorias, mais um cartão com os spreads ICE BofA. Hoje está em 0,11, e os picos coincidem com as recessões desde 1947.
  - **Risco de liquidez** (§4.4) em `/dashboard/liquidity`: hoje está em 0,86. O fator explica 48% da variação conjunta.
  - Endpoints: `GET /api/metrics/dashboards/recession-risk` e `GET /api/metrics/dashboards/liquidity-risk`.
- **Linhas diárias muito longas:** são reduzidas a ≤ 8 000 pontos na resposta (o S&P desde 1927 passou de 750 KB para ~170 KB com gzip). O crypto fica diário.
- **Testes:** 387.

**Ainda não feito na fase 4**
- ~~**Fundamentais (EDGAR)**~~: feito, ver "Fundamentais (EDGAR)" abaixo.
- **Shiller:** os dividendos e lucros chegam com 2–3 meses de atraso. O P/E e o dividend yield usam o último valor conhecido durante até ~6 meses.
- **Ingest em produção:** as novas fontes (FMI, BIS, Zillow e as 204 séries por estado) só foram carregadas na base local.

### Fase 3b — métricas crypto que faltavam ✅ (local)
- **Total: 308 métricas registadas** (eram 275). **Crypto: 69 de 109** (eram 43); **crypto + TradFi: 26 de 26** (eram 19).
- **Capitalização de mercado (7)** em `definitions/market-cap.ts`: regressão logarítmica e valor justo da capitalização total, dominância (BTC, ETH, stablecoins), TOTAL/TOTAL2/TOTAL3, carteiras top 10 (por capitalização e com pesos iguais, rebalanceadas todos os meses), heatmap de retornos das 30 maiores e preços hipotéticos com outras capitalizações.
  - O total é uma **aproximação**: soma as ~120 moedas que a Coin Metrics Community publica (faltam SOL e BNB, entre outras). Cópias noutras chains (`usdt_eth`…) só contam quando a moeda base não existe; moedas embrulhadas (WBTC, WETH…) ficam de fora. Lógica em `domain/crypto-market.ts` e `domain/crypto-portfolios.ts`.
  - Moedas migradas com preço congelado (MATIC, MKR) ficam fora das vistas "de hoje" (heatmap, hipotéticos), mas contam no histórico das carteiras.
- **Amplitude (3)** em `definitions/breadth.ts`: rácio avanços/recuos, linha avanço-recuo e índice de amplitude absoluta, sobre as moedas com preço.
- **ROI (13)** em `definitions/roi-comparisons.ts`: evolução do retorno médio por mês, bandas de ROI, ROI depois de fundos de ciclo e de sub-ciclo, desde o início e desde o último topo (em USD e em BTC), fim do QT e mercados em baixa, melhor dia da semana para DCA e dias desde quedas/subidas diárias de X%.
- **Sinais de preço (6)** em `definitions/price-signals.ts`: força face às médias móveis, média de 20 semanas acima do topo anterior, Supertrend (`math/supertrend.ts`, ATR calculado com fechos), lei de Benford, marcos de preço e desvio do ciclo atual (média geométrica dos ciclos anteriores).
- **Outras (4)** em `definitions/crypto-extras.ts`: visitas à Wikipedia sobre NFT, entradas nas exchanges (unidades e USD), percentagem de contas long/short (Binance) e posição da app da Coinbase.
- **Nova fonte `apple`:** RSS de apps gratuitas da App Store dos EUA (geral e Finanças). Só dá o dia de hoje, por isso o histórico acumula a partir da primeira recolha (6 dez. 2026: Coinbase em 39.º em Finanças, fora do top 100 geral).
- **Testes:** 426.

**Crypto que fica de fora (dados pagos ou indisponíveis)**
- UTXO e idade das moedas (HODL waves, SOPR, CDD, dormancy, liveliness, RHODL, oferta em lucro, terminal price): Glassnode ou BGeometrics (~8 $/mês).
- Santiment, X, YouTube e Etherscan (precisam de chave) e Google Trends (sem API oficial).
- **Ingest em produção:** a fonte `apple` só corre na base local.

### Fundamentais (EDGAR) ✅ (local)
- **Total: 324 métricas registadas.** **TradFi: 19 de 19** (eram 3). Com isto, o catálogo fica completo em tudo menos crypto (69/109, o resto precisa de dados pagos).
- **Nova fonte `edgar`:** `companyfacts` da SEC (XBRL dos 10-K e 10-Q) para 10 empresas: Apple, Microsoft, NVIDIA, Amazon, Alphabet, Meta, Tesla, JPMorgan, Strategy e Coinbase (`market-data/domain/companies.ts`).
  - A SEC exige um User-Agent com contacto: vem de `SEC_USER_AGENT` no `.env` e só é enviado para sec.gov. Sem a variável, os jobs são saltados. Limite: 10 pedidos/s (usamos 5).
  - A Berkshire fica de fora: os valores por ação são por ação classe A e o preço que seguimos é o da classe B.
- **12 séries por empresa** (`edgar.{ticker}.{campo}`): ativo, ativo corrente, passivo, passivo corrente, capital próprio, inventários, dívida financeira, ações em circulação, e receitas, resultado líquido, EPS e dividendo por ação dos últimos 12 meses.
  - Por período fica o valor do conceito preferido e, desse, o do relatório mais recente (as reexpressões ganham). Há listas de conceitos alternativos (a receita mudou de tag em 2018) e alternativas usadas só antes de o conceito principal existir.
  - **Desdobramentos:** cada valor por ação ou contagem de ações é ajustado pelos desdobramentos (Yahoo) posteriores à data do relatório. Os relatórios seguintes já vêm reexpressos.
  - **12 meses:** o 4.º trimestre é o ano menos os três primeiros quando o 10-K só dá o ano. O valor anual reportado ganha no fim do ano fiscal.
  - **Ações:** capa do relatório (`dei`); antes disso, média ponderada diluída; em último caso, resultado ÷ EPS (Alphabet só reporta por classe).
  - **Dívida:** dívida de longo prazo (com a parte corrente) + papel comercial + empréstimos de curto prazo, sem locações. É uma aproximação.
- **16 métricas** em `definitions/fundamentals.ts` (âmbito `stock`): ativo, dívida, passivo, ações, capitalização histórica, EPS, earnings yield, dividendos, P/E, P/B, P/S, liquidez geral e imediata, dívida/ativo, ROE e ROA.
  - Os rácios de preço são diários (preço Yahoo ajustado a desdobramentos sobre o último valor trimestral). Ficam sem valor quando o denominador não é positivo (P/E com prejuízo).
  - Cada valor trimestral conta a partir do fim do período, não da data de entrega (semanas depois).
  - P/E e EPS futuros precisam de estimativas de analistas (pagas): só histórico.
- **Validação:** 19 valores comparados com os relatórios publicados (receitas, resultados, EPS, ativo e passivo de várias empresas, incluindo EPS de antes dos desdobramentos da Apple em 2013, da NVIDIA em 2021 e da Amazon em 2021). Todos a menos de 2%.
- **Testes:** 450.
- **Ingest em produção:** só a base local tem estes dados; em produção falta definir `SEC_USER_AGENT`.

