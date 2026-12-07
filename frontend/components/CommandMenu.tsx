'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { ChartLine, Coins, Keyboard, Monitor, Moon, RefreshCw, Search, Sun } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { useCurrency } from '@/app/providers';
import { useBackToClose } from '@/hooks/use-back-to-close';
import { useMetricsCatalog } from '@/lib/metrics';
import { ALL_NAV, OPEN_COMMAND_MENU, OPEN_SHORTCUTS } from '@/lib/navigation';

type Group = 'Páginas' | 'Métricas' | 'Assets' | 'Ações';

interface Command {
  id: string;
  group: Group;
  label: string;
  hint?: string;
  icon: ReactNode;
  keys?: string[];
  /** Words that also match, besides the label. */
  terms?: string;
  href?: string;
  run?: () => void;
}

export const SYNC_NOW = 'converge:sync-now';

const COMMON_ASSETS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'DOT', 'AVAX', 'LINK', 'UNI', 'ATOM', 'APT', 'ARB', 'OP', 'SUI', 'NEAR'];
const GROUP_ORDER: Group[] = ['Páginas', 'Métricas', 'Assets', 'Ações'];
const MAX_PER_GROUP = { Páginas: 10, Métricas: 8, Assets: 6, Ações: 10 } as const;

const icon = (I: typeof Search) => <I className="h-4 w-4" />;

function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function usePortfolioAssets(enabled: boolean): string[] {
  const { data = [] } = useQuery({
    queryKey: ['command-menu-assets'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await fetch('/api/portfolio', { credentials: 'include' });
      if (!res.ok) return [];
      const data = await res.json();
      return [...new Set((data?.balances ?? []).map((b: { asset: string }) => b.asset))] as string[];
    },
  });
  return data;
}

function useCommands(open: boolean): Command[] {
  const { setTheme } = useTheme();
  const { setCurrency } = useCurrency();
  const { data: metrics = [] } = useMetricsCatalog();
  const owned = usePortfolioAssets(open);
  return useMemo(() => {
    const pages: Command[] = ALL_NAV.map((n) => ({ id: n.href, group: 'Páginas', label: n.title, hint: n.description, icon: icon(n.icon), keys: ['G', n.key.toUpperCase()], href: n.href }));
    const metricCmds: Command[] = metrics.map((m) => ({ id: `m:${m.slug}`, group: 'Métricas', label: m.title, hint: m.subcategory, terms: `${m.slug} ${m.category} ${m.subcategory}`, icon: icon(ChartLine), href: `/dashboard/metrics/${m.slug}` }));
    const assets: Command[] = [...new Set([...owned, ...COMMON_ASSETS])].map((a) => ({
      id: `a:${a}`, group: 'Assets', label: a, hint: owned.includes(a) ? 'No teu portfolio' : undefined, icon: <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-muted text-[8px] font-semibold">{a.slice(0, 2)}</span>, href: `/dashboard/portfolio/${a.toLowerCase()}`,
    }));
    const actions: Command[] = [
      { id: 'sync', group: 'Ações', label: 'Sincronizar exchanges', icon: icon(RefreshCw), run: () => window.dispatchEvent(new Event(SYNC_NOW)) },
      { id: 'theme-dark', group: 'Ações', label: 'Tema escuro', terms: 'dark modo', icon: icon(Moon), run: () => setTheme('dark') },
      { id: 'theme-light', group: 'Ações', label: 'Tema claro', terms: 'light modo', icon: icon(Sun), run: () => setTheme('light') },
      { id: 'theme-system', group: 'Ações', label: 'Tema do sistema', terms: 'system modo', icon: icon(Monitor), run: () => setTheme('system') },
      ...(['EUR', 'USD', 'BTC'] as const).map((c) => ({ id: `cur-${c}`, group: 'Ações' as const, label: `Mostrar valores em ${c}`, terms: 'moeda currency', icon: icon(Coins), run: () => setCurrency(c) })),
      { id: 'shortcuts', group: 'Ações', label: 'Atalhos de teclado', terms: 'teclas keyboard', icon: icon(Keyboard), keys: ['?'], run: () => window.dispatchEvent(new Event(OPEN_SHORTCUTS)) },
    ];
    return [...pages, ...metricCmds, ...assets, ...actions];
  }, [metrics, owned, setTheme, setCurrency]);
}

/** With no query: pages and actions. With one: the best matches of every group. */
function filterCommands(all: Command[], query: string): Command[] {
  const q = normalize(query.trim());
  const pick = q ? all.filter((c) => normalize(`${c.label} ${c.hint ?? ''} ${c.terms ?? ''}`).includes(q)) : all.filter((c) => c.group === 'Páginas' || c.group === 'Ações');
  const starts = (c: Command) => (normalize(c.label).startsWith(q) ? 0 : 1);
  return GROUP_ORDER.flatMap((g) => pick.filter((c) => c.group === g).sort((a, b) => starts(a) - starts(b)).slice(0, MAX_PER_GROUP[g]));
}

function useOpenShortcut(setOpen: (fn: (o: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(() => true);
    document.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_COMMAND_MENU, onOpen);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_COMMAND_MENU, onOpen);
    };
  }, [setOpen]);
}

export function CommandMenu() {
  const router = useRouter();
  const [open, setOpenRaw] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const setOpen = useCallback((fn: (o: boolean) => boolean) => {
    setOpenRaw(fn);
    setQuery('');
    setSelected(0);
  }, []);
  useOpenShortcut(setOpen);
  const close = useCallback(() => setOpenRaw(false), []);
  const { keepEntry } = useBackToClose(open, close);
  const results = filterCommands(useCommands(open), query);

  const choose = (c: Command | undefined) => {
    if (!c) return;
    if (c.href) {
      keepEntry();
      router.replace(c.href);
    }
    setOpenRaw(false);
    c.run?.();
  };

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = results.length;
      setSelected((i) => (n ? (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(results[selected]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => setOpenRaw(o)}>
      <DialogContent className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg [&>button]:hidden" onKeyDown={onKeyDown}>
        <VisuallyHidden>
          <DialogTitle>Procurar</DialogTitle>
        </VisuallyHidden>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            placeholder="Procurar páginas, métricas, assets ou ações…"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            role="combobox"
            aria-expanded
            aria-controls="cmd-results"
            aria-activedescendant={results[selected] ? `cmd-${results[selected].id}` : undefined}
            aria-label="Procurar"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} id="cmd-results" role="listbox" aria-label="Resultados" className="max-h-[min(60vh,26rem)] overflow-y-auto overscroll-contain py-1.5">
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground" role="status">
              Sem resultados para “{query}”
            </p>
          ) : (
            <CommandList results={results} selected={selected} onHover={setSelected} onChoose={choose} />
          )}
        </div>
        <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navegar</span>
          <span className="flex items-center gap-1"><Kbd>↵</Kbd> abrir</span>
          <span className="ml-auto flex items-center gap-1"><Kbd>?</Kbd> todos os atalhos</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CommandList({ results, selected, onHover, onChoose }: { results: Command[]; selected: number; onHover: (i: number) => void; onChoose: (c: Command) => void }) {
  return (
    <>
      {GROUP_ORDER.map((g) => {
        const items = results.map((c, i) => ({ c, i })).filter(({ c }) => c.group === g);
        if (!items.length) return null;
        return (
          <div key={g} role="group" aria-label={g} className="py-1">
            <p className="px-4 pb-1 pt-1.5 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">{g}</p>
            {items.map(({ c, i }) => (
              <button
                key={c.id}
                id={`cmd-${c.id}`}
                type="button"
                role="option"
                aria-selected={selected === i}
                onPointerMove={() => selected !== i && onHover(i)}
                onClick={() => onChoose(c)}
                className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm ${selected === i ? 'bg-accent text-accent-foreground' : ''}`}
              >
                <span className="text-muted-foreground" aria-hidden="true">{c.icon}</span>
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.hint && <span className="hidden truncate text-xs text-muted-foreground sm:inline">{c.hint}</span>}
                {c.keys && <span className="flex gap-0.5">{c.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>}
              </button>
            ))}
          </div>
        );
      })}
    </>
  );
}
