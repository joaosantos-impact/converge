/**
 * Converge's loading mark: the logo breathing over a thin sliding bar.
 * The logo is a CSS mask filled with the text colour, so it follows the theme
 * on the very first paint (no flash while next-themes mounts).
 */
export function BrandLoader({ label = 'A carregar', className = '' }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-4 ${className}`}>
      <span
        aria-hidden
        className="brand-loader-mark size-10 bg-foreground"
        style={{ maskImage: 'url(/icons/converge_preto.svg)', WebkitMaskImage: 'url(/icons/converge_preto.svg)', maskSize: 'contain', WebkitMaskSize: 'contain', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center' }}
      />
      <span aria-hidden className="relative h-0.5 w-16 overflow-hidden rounded-full bg-foreground/10">
        <span className="brand-loader-bar absolute inset-y-0 left-0 w-1/3 rounded-full bg-foreground/70" />
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Full-area loader for pages and route changes. */
export function PageLoader({ label }: { label?: string }) {
  return <BrandLoader label={label} className="min-h-[50vh] flex-1" />;
}
