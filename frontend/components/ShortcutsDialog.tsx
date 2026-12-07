'use client';

import { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Kbd, useModKey } from '@/components/ui/kbd';
import { useBackToClose } from '@/hooks/use-back-to-close';
import { useGlobalShortcuts } from '@/hooks/use-shortcuts';
import { ALL_NAV, OPEN_SHORTCUTS } from '@/lib/navigation';

/** "?" lists every keyboard shortcut; also mounts the global ones. */
export function ShortcutsDialog() {
  useGlobalShortcuts();
  const mod = useModKey();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useBackToClose(open, close);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_SHORTCUTS, onOpen);
    return () => window.removeEventListener(OPEN_SHORTCUTS, onOpen);
  }, []);

  const rows: [string, string[]][] = [
    ['Procurar e comandos', [mod, 'K']],
    ['Procurar nas métricas', ['/']],
    ['Esta lista', ['?']],
    ...ALL_NAV.map((n): [string, string[]] => [`Ir para ${n.title}`, ['G', n.key.toUpperCase()]]),
    ['Fechar painel ou menu', ['Esc']],
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Atalhos de teclado</DialogTitle>
          <DialogDescription>“G” seguido de uma letra abre uma página.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border text-sm">
          {rows.map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-2">
              <dt>{label}</dt>
              <dd className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
