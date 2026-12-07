'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatValue, type TableChart } from '@/lib/metrics';

/** True while the element has columns hidden past its right edge. */
function useMoreToTheRight() {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const update = useCallback(() => {
    const el = ref.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);
  useEffect(() => {
    update();
    const observer = new ResizeObserver(update);
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [update]);
  return { ref, more, update };
}

/**
 * A plain data table (e.g. statistics per recession). Numbers right-aligned in tabular
 * figures, never wrapped; on narrow screens the row labels stay pinned and a fade on the
 * right edge shows there are more columns to scroll to.
 */
export function TableChartView({ chart }: { chart: TableChart }) {
  const { ref, more, update } = useMoreToTheRight();
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <TableHead chart={chart} />
          <TableBody chart={chart} />
        </table>
      </div>
      {more && <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent" />}
    </div>
  );
}

const ROW_LABEL = 'sticky left-0 z-10 bg-card shadow-[inset_-1px_0_0_var(--border)] py-1.5 pr-4 text-left font-normal';

function TableHead({ chart }: { chart: TableChart }) {
  return (
    <thead>
      <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
        <th className={ROW_LABEL} scope="col" />
        {chart.columns.map((c) => (
          <th key={c.label} className="min-w-[5.5rem] py-2 pl-4 text-right align-bottom font-normal" scope="col">
            {c.label}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function TableBody({ chart }: { chart: TableChart }) {
  return (
    <tbody>
      {chart.rows.map((r) => (
        <tr key={r.label} className="border-b border-border/60 last:border-0">
          <th className={`${ROW_LABEL} max-w-[11rem] sm:max-w-none`} scope="row">
            {r.label}
          </th>
          {r.values.map((v, i) => (
            <td key={i} className="whitespace-nowrap py-1.5 pl-4 text-right tabular-nums">
              {v === null ? <span className="text-muted-foreground">—</span> : formatValue(v, chart.columns[i].format)}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
