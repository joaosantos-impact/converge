'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Popover as P } from 'radix-ui';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * An (i) that shows an explanation: on hover with a mouse, on tap with touch,
 * and on Enter/Space from the keyboard. Long explanations live here, never as
 * paragraphs on the page.
 */
export function InfoTip({ children, label = 'Mais informação', className, side = 'bottom', align = 'start' }: {
  children: ReactNode;
  label?: string;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hoverOpen = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hoverClose = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Trigger
        type="button"
        aria-label={label}
        onPointerEnter={hoverOpen}
        onPointerLeave={hoverClose}
        className={cn('hit-slop inline-flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground data-[state=open]:text-foreground', className)}
      >
        <Info className="size-3.5" aria-hidden />
      </P.Trigger>
      <P.Portal>
        <P.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={12}
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-50 max-w-[min(26rem,calc(100vw-1.5rem))] space-y-2 rounded-md border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

/** Secondary line inside an InfoTip (method notes, sources, disclaimers). */
export function InfoNote({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}
