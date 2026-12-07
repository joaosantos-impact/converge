'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ALL_NAV, OPEN_SHORTCUTS } from '@/lib/navigation';

const SEQUENCE_MS = 1200;

function typingIn(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]');
}

/** App-wide keys: "G" then a letter opens a page, "?" lists every shortcut. */
export function useGlobalShortcuts() {
  const router = useRouter();
  useEffect(() => {
    let gAt = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typingIn(e.target)) return;
      if (e.key === '?') {
        e.preventDefault();
        window.dispatchEvent(new Event(OPEN_SHORTCUTS));
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'g') {
        gAt = Date.now();
        return;
      }
      const item = Date.now() - gAt < SEQUENCE_MS ? ALL_NAV.find((n) => n.key === key) : undefined;
      gAt = 0;
      if (!item) return;
      e.preventDefault();
      router.push(item.href);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [router]);
}
