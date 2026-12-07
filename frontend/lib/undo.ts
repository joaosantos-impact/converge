'use client';

import { toast } from 'sonner';

/**
 * Undo instead of "are you sure?": the change shows at once (optimistic), a toast offers
 * to undo it for a few seconds, and only then is it sent to the server. Leaving the page
 * sends it right away (keepalive), so nothing is lost.
 */
export interface UndoableAction {
  /** Toast text, e.g. "Binance removida". */
  message: string;
  /** Update the UI as if the change was done. */
  apply: () => void;
  /** Put the UI back (undo, or the server refused). */
  revert: () => void;
  /** Send the change. Throw to have it reverted. */
  commit: (opts: { keepalive: boolean }) => Promise<void>;
  /** Shown if the server refuses. */
  errorMessage?: string;
}

const UNDO_MS = 6000;

export function runUndoable(a: UndoableAction): void {
  let settled = false;
  const send = async (keepalive: boolean) => {
    if (settled) return;
    settled = true;
    window.removeEventListener('pagehide', onLeave);
    try {
      await a.commit({ keepalive });
    } catch {
      a.revert();
      toast.error(a.errorMessage ?? 'Não foi possível concluir. Repusemos o que estava.');
    }
  };
  const onLeave = () => void send(true);
  a.apply();
  window.addEventListener('pagehide', onLeave);
  toast(a.message, {
    duration: UNDO_MS,
    action: { label: 'Desfazer', onClick: () => undo() },
    onAutoClose: () => void send(false),
    onDismiss: () => void send(false),
  });
  function undo() {
    if (settled) return;
    settled = true;
    window.removeEventListener('pagehide', onLeave);
    a.revert();
  }
}
