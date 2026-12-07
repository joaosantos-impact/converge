"use client";

import { useEffect, ViewTransition } from "react";
import { Search } from "lucide-react";
import { SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CurrencySelector } from "@/components/CurrencySelector";
import { CommandMenu, SYNC_NOW } from "@/components/CommandMenu";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { ViewTransitionGuard } from "@/components/ViewTransitionGuard";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageInfoProvider, PageInfoSlot } from "@/components/layout/page-info";
import { Kbd, useModKey } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAutoSync } from "@/hooks/use-auto-sync";
import { useExchangeAccounts } from "@/hooks/use-exchange-accounts";
import { OPEN_COMMAND_MENU } from "@/lib/navigation";

function SyncIndicator() {
  const { syncing, triggerSync } = useAutoSync();
  useExchangeAccounts(); // keep query warm for exchanges/integrations

  // "Sincronizar exchanges" in the command menu.
  useEffect(() => {
    const onSync = () => void triggerSync();
    window.addEventListener(SYNC_NOW, onSync);
    return () => window.removeEventListener(SYNC_NOW, onSync);
  }, [triggerSync]);

  if (!syncing) return null;

  return (
    <div className="flex items-center gap-1.5" title="A sincronizar…" role="status">
      <div className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-muted-foreground/20 border-t-muted-foreground" />
      <span className="hidden text-[11px] text-muted-foreground sm:inline">A sincronizar</span>
    </div>
  );
}

/** Opens the command menu; shows its shortcut so people learn it. */
function SearchButton() {
  const mod = useModKey();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_MENU))}
          className="hit-slop flex h-8 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label="Procurar"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Procurar</span>
          <span className="hidden items-center gap-0.5 md:flex">
            <Kbd>{mod}</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="md:hidden">Procurar ({mod} K)</TooltipContent>
    </Tooltip>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <PageInfoProvider>
      <AppSidebar />
      {/* Full width with short margins, as in the LuxMotion back-office. The inset is
          exactly one screen tall and only <main> scrolls, so a page can fill the height
          (charts grow into it) instead of scrolling. Safe-area padding keeps the header
          clear of the notch and the content clear of the home indicator. */}
      <SidebarInset className="h-svh min-h-0 overflow-hidden bg-background">
        <header className="pt-safe shrink-0 border-b border-border">
          <div className="flex h-14 items-center gap-2 pl-4 pr-[max(1rem,env(safe-area-inset-right))] sm:gap-3 lg:pl-6 lg:pr-[max(1.5rem,env(safe-area-inset-right))]">
            <SidebarTrigger className="hit-slop -ml-2 hover:bg-muted" />
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Breadcrumbs />
              <PageInfoSlot />
            </div>
            <SyncIndicator />
            <SearchButton />
            <CurrencySelector />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col overflow-auto [scrollbar-gutter:stable] pl-4 pr-[max(1rem,env(safe-area-inset-right))] pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pl-6 lg:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pt-5 lg:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <ErrorBoundary>
            {/* Page changes cross-fade (React view transitions; off with reduced motion). */}
            <ViewTransition name="page">
              <div className="flex flex-1 flex-col">{children}</div>
            </ViewTransition>
          </ErrorBoundary>
        </main>
      </SidebarInset>
      </PageInfoProvider>
      <CommandMenu />
      <ShortcutsDialog />
      <ViewTransitionGuard />
    </SidebarProvider>
  );
}
