import type { ReactNode } from 'react';

/**
 * A column beside the main chart that scrolls on its own on wide screens, so a long
 * list does not make the whole page taller. On narrow screens it just follows the chart.
 */
export function SidePanel({ children }: { children: ReactNode }) {
  return (
    <aside className="min-h-0 lg:relative">
      <div className="space-y-4 lg:absolute lg:inset-0 lg:overflow-y-auto lg:pr-1">{children}</div>
    </aside>
  );
}

/** Card whose chart takes all the height left on the page. */
export function ChartCard({ title, actions, children }: { title?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-h-[380px] min-w-0 flex-1 flex-col rounded-md border border-border bg-card p-3 sm:p-4">
      {(title || actions) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {title && <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm font-medium">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
