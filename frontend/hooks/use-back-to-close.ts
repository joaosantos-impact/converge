'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Predictive back: while an overlay (sheet, drawer, dialog, menu) is open it owns one
 * history entry, so the system Back gesture (Android's predictive back, the iOS edge
 * swipe, the browser button) closes the overlay instead of leaving the page.
 *
 * Closing it any other way pops that entry again. Before navigating from inside the
 * overlay call `keepEntry()` and navigate with `replace`, so the new page takes the
 * overlay's entry and Back goes to where the user was before opening it.
 */
export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  const keep = useRef(false);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    if (!open) return;
    const id = Math.random().toString(36).slice(2);
    keep.current = false;
    window.history.pushState({ ...window.history.state, __overlay: id }, '');
    let poppedByBack = false;
    const onPop = () => {
      poppedByBack = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!poppedByBack && !keep.current && window.history.state?.__overlay === id) window.history.back();
    };
  }, [open]);

  return { keepEntry: useCallback(() => void (keep.current = true), []) };
}
