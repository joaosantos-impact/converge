'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { InfoTip } from '@/components/ui/info-tip';

/**
 * The page's title is already the last breadcrumb, so pages don't repeat it.
 * Their explanation goes into an (i) right after the breadcrumb: the header
 * renders a slot and <PageInfo> portals into it.
 */
const SlotContext = createContext<{ el: HTMLElement | null; setEl: (el: HTMLElement | null) => void } | null>(null);

export function PageInfoProvider({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  return <SlotContext.Provider value={{ el, setEl }}>{children}</SlotContext.Provider>;
}

export function PageInfoSlot() {
  const ctx = useContext(SlotContext);
  return <span ref={ctx?.setEl} className="flex shrink-0 items-center" />;
}

export function PageInfo({ children }: { children: ReactNode }) {
  const el = useContext(SlotContext)?.el;
  if (!el) return null;
  return createPortal(<InfoTip label="Sobre esta página">{children}</InfoTip>, el);
}
