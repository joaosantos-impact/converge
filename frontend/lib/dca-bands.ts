import type { Pane, TimeChart } from '@/lib/metrics';

/**
 * Risk-weighted DCA: ten bands of 0.1. Below 0.5 you buy, more the lower the
 * risk (1x at 0.4–0.5 up to 5x at 0–0.1). Above 0.5 you sell y, 2y… up to 5y,
 * where y = holdings ÷ 15, so selling through every band empties the position.
 */
export const DCA_BANDS: NonNullable<Pane['hbands']> = Array.from({ length: 10 }, (_, k) => {
  const buy = k < 5;
  const n = buy ? 5 - k : k - 4;
  return { y0: k / 10, y1: (k + 1) / 10, risk: k / 10 + 0.05, label: buy ? `${n}x` : `${n}y`, hint: buy ? `compra ${n}x` : `vende ${n}y` };
});

/** The same chart with the DCA bands behind every 0–1 risk axis (left or right). */
export function withDcaBands(chart: TimeChart): TimeChart {
  const onRight = DCA_BANDS.map((b) => ({ ...b, axis: 'right' as const }));
  return {
    ...chart,
    panes: chart.panes.map((p) => (p.format === 'risk' ? { ...p, hbands: DCA_BANDS } : p.right?.format === 'risk' ? { ...p, hbands: onRight } : p)),
  };
}
