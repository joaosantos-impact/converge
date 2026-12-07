'use client';

import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';

/** A small label and a row of mutually exclusive options; the selected one sits on a sliding pill. */
export function Segmented<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
  info,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  /** Usually an InfoTip, shown right after the label. */
  info?: ReactNode;
}) {
  const pill = useId();
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {label}
        {info}
      </div>
      <div className="flex items-center gap-0.5 rounded-sm bg-muted p-0.5" role="group" aria-label={label}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => onChange(o.value)}
              aria-pressed={on}
              className={`relative rounded-sm px-2.5 py-1 text-xs transition-colors ${on ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {/* The pill slides on a spring: clicking again mid-slide turns it from where it is. */}
              {on && <motion.span layoutId={pill} className="absolute inset-0 rounded-sm bg-background shadow-sm" transition={{ type: 'spring', stiffness: 550, damping: 42 }} />}
              <span className="relative">{o.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
