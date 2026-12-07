/* eslint-disable @next/next/no-img-element -- remote coin logos, already small and cached by the provider's CDN */

/** The coin's logo, or its first letter while there is none. */
export function CoinIcon({ coin, size = 24 }: { coin: { image: string | null; symbol: string }; size?: number }) {
  if (!coin.image) {
    return (
      <span className="grid shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground" style={{ width: size, height: size }} aria-hidden>
        {coin.symbol.slice(0, 1)}
      </span>
    );
  }
  return <img src={coin.image} alt="" width={size} height={size} loading="lazy" decoding="async" className="shrink-0 rounded-full" style={{ width: size, height: size }} />;
}
