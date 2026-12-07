'use client';

import * as React from 'react';
import { decode, encode } from 'blurhash';
import { cn } from '@/lib/utils';

/**
 * An image that paints a BlurHash of itself while it loads, then fades in. Remote images
 * (avatars) come without a hash, so the first load computes one in the browser and keeps
 * it (localStorage); every later visit shows the blur at once.
 */
const STORE = 'converge-blurhash:';
const SIZE = 32;

function hashToDataUrl(hash: string): string | null {
  try {
    const pixels = decode(hash, SIZE, SIZE);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), SIZE, SIZE), 0, 0);
    return canvas.toDataURL();
  } catch {
    return null;
  }
}

function hashOf(img: HTMLImageElement): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    return encode(ctx.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE, 4, 4);
  } catch {
    return null; // a cross-origin image without CORS can't be read: no hash, no harm
  }
}

function readStored(src: string): string | null {
  try {
    return localStorage.getItem(STORE + src);
  } catch {
    return null;
  }
}

export function BlurImage({ src, alt, hash, className, imgClassName }: { src: string; alt: string; hash?: string; className?: string; imgClassName?: string }) {
  const [loaded, setLoaded] = React.useState(false);
  const [placeholder, setPlaceholder] = React.useState<string | null>(null);
  // Reading pixels needs CORS; a host that refuses it gets a plain load instead.
  const [cors, setCors] = React.useState(true);
  React.useEffect(() => {
    const h = hash ?? readStored(src);
    const url = h ? hashToDataUrl(h) : null;
    queueMicrotask(() => setPlaceholder(url));
  }, [src, hash]);

  const onLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setLoaded(true);
    if (!cors || hash || readStored(src)) return;
    const h = hashOf(e.currentTarget);
    if (h) try { localStorage.setItem(STORE + src, h); } catch { /* storage full or blocked */ }
  };

  return (
    <span className={cn('blur-placeholder block overflow-hidden bg-muted', className)} style={placeholder ? { backgroundImage: `url(${placeholder})` } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- remote avatars; next/image would proxy them */}
      <img key={String(cors)} src={src} alt={alt} crossOrigin={cors ? 'anonymous' : undefined} referrerPolicy="no-referrer" onLoad={onLoad} onError={() => cors && setCors(false)} data-loaded={loaded} className={cn('h-full w-full object-cover', imgClassName)} />
    </span>
  );
}
