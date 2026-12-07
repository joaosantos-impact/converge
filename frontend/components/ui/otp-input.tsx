'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * A 6-digit one-time code. One real input underneath (so paste, the iOS/Android
 * keyboard suggestion and password managers fill it: autocomplete="one-time-code"),
 * drawn as six boxes. Calls `onComplete` as soon as the last digit is in.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled,
  autoFocus,
  className,
  boxClassName,
  'aria-label': ariaLabel = 'Código de verificação',
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  boxClassName?: string;
  'aria-label'?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  const set = (raw: string) => {
    const v = raw.replace(/\D/g, '').slice(0, length);
    onChange(v);
    if (v.length === length && v !== value) onComplete?.(v);
  };
  return (
    <div className={cn('relative', className)}>
      <input
        value={value}
        onChange={(e) => set(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`\\d{${length}}`}
        maxLength={length}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none disabled:cursor-not-allowed"
      />
      <div className="flex justify-between gap-2" aria-hidden="true">
        {Array.from({ length }, (_, i) => {
          const active = focused && (i === value.length || (i === length - 1 && value.length === length));
          return (
            <div
              key={i}
              className={cn(
                'flex h-12 flex-1 items-center justify-center rounded-md border border-input font-mono text-xl tabular-nums transition-[border-color,box-shadow]',
                active && 'border-ring ring-[3px] ring-ring/30',
                disabled && 'opacity-50',
                boxClassName,
              )}
            >
              {value[i] ?? (active ? <span className="h-5 w-px animate-pulse bg-current" /> : '')}
            </div>
          );
        })}
      </div>
    </div>
  );
}
