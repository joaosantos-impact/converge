'use client';

import { BrandLoader } from './BrandLoader';

/**
 * Square spinner — the standard loading indicator for Converge.
 * Use this everywhere instead of circular spinners or raw skeleton blocks.
 */
export function Spinner({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizeClass = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';
  return (
    <div className={`${sizeClass} border-2 border-muted-foreground/20 border-t-muted-foreground animate-spin ${className}`} />
  );
}

/**
 * Full-height centered spinner — use for page-level loading states.
 */
export function PageSpinner() {
  return (
    <BrandLoader className="py-32" />
  );
}

/**
 * Inline spinner for use within skeleton layouts — centered inside skeleton blocks.
 */
export function SkeletonSpinner({ height = 'h-[400px]' }: { height?: string }) {
  return (
    <BrandLoader className={height} />
  );
}
