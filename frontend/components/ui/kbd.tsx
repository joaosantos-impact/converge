import * as React from 'react';
import { cn } from '@/lib/utils';

/** A key hint, e.g. <Kbd>⌘</Kbd><Kbd>K</Kbd>. */
export function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 select-none items-center justify-center rounded-sm border border-border bg-muted px-1 font-sans text-[10px] font-medium text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** "⌘" on Apple platforms, "Ctrl" elsewhere. */
export function useModKey(): string {
  const [mod, setMod] = React.useState('⌘');
  React.useEffect(() => {
    const apple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!apple) queueMicrotask(() => setMod('Ctrl'));
  }, []);
  return mod;
}
