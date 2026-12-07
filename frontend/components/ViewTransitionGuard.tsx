'use client';

import { useEffect } from 'react';

/**
 * A view transition started while the tab is hidden is aborted by the browser
 * ("Transition was aborted because of invalid state"). The page still updates, only the
 * animation is skipped, but React leaves the rejection unhandled. Swallow that one error.
 */
function isAbortedTransition(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'InvalidStateError' && /Transition was aborted/i.test(reason.message);
}

export function ViewTransitionGuard() {
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => isAbortedTransition(e.reason) && e.preventDefault();
    const onError = (e: ErrorEvent) => isAbortedTransition(e.error) && e.preventDefault();
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('error', onError);
    return () => {
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('error', onError);
    };
  }, []);
  return null;
}
