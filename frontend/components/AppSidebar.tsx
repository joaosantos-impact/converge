"use client";

import { useState } from "react";
import { BlurImage } from "@/components/ui/blur-image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { ConvergeLogo } from "@/components/ConvergeLogo";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSession, signOut } from "@/lib/auth-client";
import { initialsOf, useHydrated } from "@/lib/use-hydrated";
import { Settings, LogOut } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { MAIN_NAV, MARKET_NAV, METRICS_NAV, type NavItem } from "@/lib/navigation";
import { groupHref, groupOfMetric, METRIC_GROUPS, type MetricGroup } from "@/lib/metric-groups";
import { usePrefetchOnIntent } from "@/lib/prefetch";

const mainNav = MAIN_NAV;
const marketNav = MARKET_NAV;

/** Keep the active group visible when the sidebar has to scroll (the list is long). */
function scrollIntoViewOnce(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest' });
}

/** A metric group is active on its own page and on any metric of its own. */
function groupActive(pathname: string, g: MetricGroup): boolean {
  if (pathname.startsWith(groupHref(g))) return true;
  const m = /^\/dashboard\/metrics\/([^/]+)$/.exec(pathname);
  return !!m && m[1] !== 'grupo' && groupOfMetric(m[1]) === g;
}

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: liveSession } = useSession();
  // The server has no session: render the user only after hydration, or React reports a mismatch.
  const session = useHydrated() ? liveSession : null;
  const { isMobile, setOpenMobile, closeMobileForNavigation } = useSidebar();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const intent = usePrefetchOnIntent();

  const userName = session?.user?.name || session?.user?.email?.split('@')[0] || 'Conta';

  const closeSidebarIfMobile = () => {
    if (isMobile) closeMobileForNavigation();
  };

  const handleLogout = async () => {
    setLogoutOpen(false);
    await signOut();
    router.push('/');
  };

  const renderNavItems = (items: NavItem[]) => (
    <SidebarMenu className="gap-0.5">
      {items.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
        
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton 
              asChild 
              isActive={isActive}
              className="group/nav h-9 px-2.5 transition-colors hover:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium md:h-8"
            >
              {/* On mobile the drawer owns a history entry: replace it, so Back returns
                  to the page the drawer was opened on. */}
              <Link href={item.href} replace={isMobile} onClick={closeSidebarIfMobile} {...intent(item.href)} aria-current={isActive ? 'page' : undefined} aria-keyshortcuts={`G ${item.key.toUpperCase()}`}>
                <item.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 text-xs">{item.title}</span>
                <span className="hidden gap-0.5 opacity-0 transition-opacity group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100 md:flex" aria-hidden="true">
                  <Kbd className="h-4 min-w-4 text-[9px]">G</Kbd>
                  <Kbd className="h-4 min-w-4 text-[9px]">{item.key.toUpperCase()}</Kbd>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );

  const settingsActive = pathname.startsWith('/dashboard/settings');

  return (
    <Sidebar className="border-r-0">
      <SidebarHeader className="pt-[max(1rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-2.5">
        <Link href="/dashboard/portfolio" replace={isMobile} onClick={closeSidebarIfMobile} className="flex items-center gap-2.5 min-h-8 pl-2.5">
          <ConvergeLogo size={44} className="shrink-0" />
          <span className="text-2xl font-semibold text-black dark:text-white font-brand">Converge</span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup className="py-1">
          <SidebarGroupLabel className="text-[9px] text-muted-foreground uppercase tracking-widest px-2 mb-0.5">
            Principal
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderNavItems(mainNav)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-1">
          <SidebarGroupLabel className="text-[9px] text-muted-foreground uppercase tracking-widest px-2 mb-0.5">
            Mercado
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderNavItems(marketNav)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-1">
          <SidebarGroupLabel asChild className="text-[9px] text-muted-foreground uppercase tracking-widest px-2 mb-0.5">
            <Link
              href={METRICS_NAV.href}
              replace={isMobile}
              onClick={closeSidebarIfMobile}
              {...intent(METRICS_NAV.href)}
              aria-current={pathname === METRICS_NAV.href ? 'page' : undefined}
              title="Todas as métricas e pesquisa"
              className={`transition-colors hover:text-foreground ${pathname === METRICS_NAV.href ? 'text-foreground' : ''}`}
            >
              Métricas
            </Link>
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {METRIC_GROUPS.map((g, i) => {
                const isActive = groupActive(pathname, g);
                const href = groupHref(g);
                return (
                  <SidebarMenuItem key={g.slug} className={i > 0 && g.universe !== METRIC_GROUPS[i - 1].universe ? 'mt-1.5' : undefined}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      className="h-8 px-2.5 transition-colors hover:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium md:h-7"
                    >
                      <Link
                        ref={isActive ? scrollIntoViewOnce : undefined}
                        href={href}
                        replace={isMobile}
                        onClick={closeSidebarIfMobile}
                        {...intent(href)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <g.icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="flex-1 truncate text-xs">{g.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="space-y-0.5 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]">
        <button
          onClick={() => {
            if (isMobile) setOpenMobile(false);
            setLogoutOpen(true);
          }}
          className="flex items-center gap-2 w-full px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/50 transition-colors cursor-pointer"
          aria-label="Terminar sessão"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sair</span>
        </button>

        <SidebarSeparator />

        <Link href="/dashboard/settings" replace={isMobile} onClick={closeSidebarIfMobile} {...intent('/dashboard/settings')}>
          <div className={`flex items-center gap-2 px-2 py-1.5 transition-colors cursor-pointer ${
            settingsActive ? 'bg-sidebar-accent' : 'hover:bg-sidebar-accent/50'
          }`}>
            <div className="w-7 h-7 bg-muted flex items-center justify-center text-[10px] font-medium shrink-0 rounded-sm overflow-hidden">
              {session?.user?.image ? (
                <BlurImage src={session.user.image} alt="" className="h-full w-full" />
              ) : (
                initialsOf(userName)
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{userName}</p>
              <p className="text-[10px] text-muted-foreground">Conta & Definições</p>
            </div>
            <Settings className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          </div>
        </Link>
      </SidebarFooter>

      {/* Logout confirmation dialog */}
      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminar sessão?</AlertDialogTitle>
            <AlertDialogDescription>
              Tens a certeza que queres sair da tua conta?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout}>Sair</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sidebar>
  );
}
