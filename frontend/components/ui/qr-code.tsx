'use client';

import { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * A QR code drawn locally as SVG. The data never leaves the browser, which
 * matters for a TOTP URI: it carries the shared secret.
 */
export function QrCode({ value, size = 176, label = 'QR code' }: { value: string; size?: number; label?: string }) {
  const path = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) if (qr.modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
    }
    return { d, n };
  }, [value]);
  const quiet = 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${path.n + quiet * 2} ${path.n + quiet * 2}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect x={-quiet} y={-quiet} width={path.n + quiet * 2} height={path.n + quiet * 2} fill="#fff" />
      <path d={path.d} fill="#000" />
    </svg>
  );
}
