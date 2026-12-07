import { Coins, Droplets, LayoutGrid, Gauge, Link2, Settings, TrendingDown, Wallet, type LucideIcon } from 'lucide-react';

/** The app's pages, shared by the sidebar, the command menu and the keyboard shortcuts. */
export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description?: string;
  /** "G then <key>" jumps here. */
  key: string;
}

export const MAIN_NAV: NavItem[] = [
  { title: 'Portfolio', href: '/dashboard/portfolio', icon: Wallet, key: 'p' },
  { title: 'Exchanges', href: '/dashboard/integrations', icon: Link2, description: 'Ligar e gerir exchanges', key: 'e' },
];

export const MARKET_NAV: NavItem[] = [
  { title: 'Moedas', href: '/dashboard/moedas', icon: Coins, description: 'Preços e variações das principais criptomoedas', key: 'o' },
  { title: 'Risco crypto', href: '/dashboard/risk', icon: Gauge, description: 'Risco agregado do mercado crypto', key: 'r' },
  { title: 'Risco de recessão', href: '/dashboard/recession', icon: TrendingDown, description: 'Probabilidade de recessão nos EUA', key: 'c' },
  { title: 'Liquidez', href: '/dashboard/liquidity', icon: Droplets, description: 'Risco de liquidez macro', key: 'l' },
];

/** The metrics overview (search and every group); each group has its own sidebar entry (lib/metric-groups.ts). */
export const METRICS_NAV: NavItem = { title: 'Visão geral', href: '/dashboard/metrics', icon: LayoutGrid, description: 'Procurar métricas de preço, on-chain, macro e TradFi', key: 'm' };

export const SETTINGS_NAV: NavItem = { title: 'Definições', href: '/dashboard/settings', icon: Settings, key: 'd' };

export const ALL_NAV: NavItem[] = [...MAIN_NAV, ...MARKET_NAV, { ...METRICS_NAV, title: 'Métricas' }, SETTINGS_NAV];

/** Events other components send to open the command menu or the shortcuts list. */
export const OPEN_COMMAND_MENU = 'converge:open-command-menu';
export const OPEN_SHORTCUTS = 'converge:open-shortcuts';
