import {
  Banknote, Blocks, BookOpen, Briefcase, ChartCandlestick, Factory, House, Image, Landmark, Layers, Percent, ShieldAlert, TrendingUp, Users, Vote,
  type LucideIcon,
} from 'lucide-react';
import catalogJson from '@/lib/metric-catalog.json';
import { CATEGORY_LABEL, type CatalogItem } from '@/lib/metrics';

export const CATALOG = catalogJson as CatalogItem[];

/** A group of metrics (a catalog category): one page each, listed in the sidebar. */
export interface MetricGroup {
  /** Catalog category key ("On-Chain"). */
  key: string;
  /** URL segment (/dashboard/metrics/grupo/on-chain). */
  slug: string;
  label: string;
  icon: LucideIcon;
  universe: 'crypto' | 'macro';
}

const G = (key: string, slug: string, icon: LucideIcon, universe: MetricGroup['universe']): MetricGroup => ({ key, slug, label: CATEGORY_LABEL[key] ?? key, icon, universe });

/** Crypto first, then macro and TradFi, in the order the sidebar shows them. */
export const METRIC_GROUPS: MetricGroup[] = [
  G('Risk', 'risco', ShieldAlert, 'crypto'),
  G('Price Metric', 'preco', ChartCandlestick, 'crypto'),
  G('On-Chain', 'on-chain', Blocks, 'crypto'),
  G('Derivatives', 'derivados', Layers, 'crypto'),
  G('Social Media', 'social', Users, 'crypto'),
  G('NFT', 'nft', Image, 'crypto'),
  G('National Income & Product', 'rendimento-e-produto', Landmark, 'macro'),
  G('Money, Banking & Finance', 'moeda-e-banca', Banknote, 'macro'),
  G('Prices', 'precos-e-inflacao', Percent, 'macro'),
  G('People, Employment & Labor', 'emprego', Briefcase, 'macro'),
  G('Production & Business', 'producao-e-empresas', Factory, 'macro'),
  G('Real Estate', 'imobiliario', House, 'macro'),
  G('Politics', 'politica', Vote, 'macro'),
  G('Fundamentals', 'fundamentais', BookOpen, 'macro'),
  G('S&P Statistics', 'sp500', TrendingUp, 'macro'),
];

export const groupHref = (g: MetricGroup) => `/dashboard/metrics/grupo/${g.slug}`;
export const groupBySlug = (slug: string) => METRIC_GROUPS.find((g) => g.slug === slug);
export const groupByKey = (key: string) => METRIC_GROUPS.find((g) => g.key === key);

const CATEGORY_OF = new Map(CATALOG.map((c) => [c.slug, c.category]));

/** The group a metric belongs to (for the sidebar highlight and the breadcrumb). */
export const groupOfMetric = (slug: string) => groupByKey(CATEGORY_OF.get(slug) ?? '');
