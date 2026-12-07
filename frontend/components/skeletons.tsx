import { Skeleton } from '@/components/ui/skeleton';

/**
 * Skeleton loaders shaped like the page that is coming: the same blocks in the same
 * places, so nothing jumps when the data lands. No spinners inside them.
 */

const STAT_COLS: Record<number, string> = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' };

function StatCards({ n = 4 }: { n?: number }) {
  return (
    <div className={`grid gap-3 sm:grid-cols-2 ${STAT_COLS[n] ?? 'lg:grid-cols-4'}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="space-y-3 rounded-md border border-border bg-card p-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-1.5 w-full" />
        </div>
      ))}
    </div>
  );
}

/** A chart card: legend row, then the plot area filling the height. */
export function ChartSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`flex min-h-[380px] flex-1 flex-col gap-3 rounded-md border border-border bg-card p-4 ${className}`}>
      <div className="flex items-center justify-between">
        <div className="flex gap-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-16" />
        </div>
        <Skeleton className="h-6 w-40" />
      </div>
      <Skeleton className="flex-1" />
    </div>
  );
}

function TableRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border rounded-md border border-border bg-card">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ml-auto h-4 w-20" />
          <Skeleton className="hidden h-4 w-16 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton({ side = false, cards = 4 }: { side?: boolean; cards?: number }) {
  return (
    <div className="flex flex-1 flex-col gap-4" aria-busy="true" aria-label="A carregar">
      <StatCards n={cards} />
      <div className={`grid flex-1 gap-4 ${side ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <ChartSkeleton />
        {side && <TableRows rows={8} />}
      </div>
    </div>
  );
}

export function MetricSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4" aria-busy="true" aria-label="A carregar">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex gap-8">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
      </div>
      <ChartSkeleton className="min-h-[420px]" />
    </div>
  );
}

export function PortfolioSkeleton() {
  // Matches the list view: total value, toolbar, then the asset table.
  return (
    <div className="space-y-6" aria-busy="true" aria-label="A carregar portfolio">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="flex flex-wrap gap-4">
        <Skeleton className="h-9 w-full sm:max-w-sm" />
        <Skeleton className="h-8 w-64" />
      </div>
      <TableRows />
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div className="w-full max-w-3xl space-y-6" aria-busy="true" aria-label="A carregar">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="space-y-4 rounded-md border border-border bg-card p-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function GridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="A carregar">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-md border border-border bg-card p-4">
            <Skeleton className="h-10 w-10" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
