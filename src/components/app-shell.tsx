import { Bell, CircleHelp, Coins, Compass, Folder, House, LifeBuoy, type LucideIcon, Radar } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useMatches } from "react-router";
import { AccountMenu, initials } from "@/components/account-menu";
import { BrandMark } from "@/components/brand-mark";
import { SecondaryPanelSlot } from "@/components/secondary-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useProfile } from "@/features/auth/use-profile";
import { useBalance } from "@/features/credits/use-credits";
import { useJobsFeed } from "@/features/jobs/use-jobs";
import { useUnreadCount } from "@/features/notifications/api";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { formatCredits } from "@/lib/format";
import { PAGE_SCROLL_ID, scrollPageToTop } from "@/lib/scroll";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end: boolean;
  module?: "niches" | "competition";
  /** Left out of the phone's bottom bar (five places): reachable from the account menu there. */
  desktopOnly?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "Accueil", icon: House, end: true },
  { to: "/niches", label: "Niches", icon: Compass, end: false, module: "niches" },
  { to: "/veille", label: "Veille", icon: Radar, end: false, module: "competition" },
  { to: "/projets", label: "Projets", icon: Folder, end: false },
  { to: "/credits", label: "Crédits", icon: Coins, end: false, desktopOnly: true },
  { to: "/support", label: "Aide", icon: LifeBuoy, end: false },
];

/**
 * Route options: `wide` lays the page on the whole width of the panel, `bare` hands the whole panel to
 * the page (pages with their own header bar).
 */
export interface RouteHandle {
  wide?: boolean;
  bare?: boolean;
}

function useRouteHandle(): RouteHandle {
  const matches = useMatches();
  return matches.reduce<RouteHandle>((acc, match) => ({ ...acc, ...(match.handle as RouteHandle | undefined) }), {});
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-micro font-bold text-white",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Active icons are filled with the brand blue, outlined in white. */
function NavIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  return <Icon aria-hidden className={cn("size-5", active && "fill-brand")} />;
}

/** Icon buttons of the frame (notifications, theme, help). */
const FRAME_BUTTON = "text-frame-muted transition-colors hover:bg-frame-hover hover:text-frame-foreground";

function Rail({ nav, unread }: { nav: NavItem[]; unread: number }) {
  const profile = useProfile();
  return (
    <aside className="hidden w-20 shrink-0 flex-col text-frame-foreground md:flex" aria-label="Navigation principale">
      <div className="flex h-[60px] shrink-0 items-center justify-center">
        <Link to="/" aria-label="Monibook, accueil" className="flex size-9 items-center justify-center rounded-lg">
          <BrandMark className="size-8" />
        </Link>
      </div>
      <nav className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto pt-5">
        <ul className="flex w-full flex-col items-center gap-3">
          {nav.map(({ to, label, icon, end }) => (
            <li key={to} className="w-full px-2">
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "flex h-[60px] w-full flex-col items-center justify-center gap-1 rounded-2xl transition-[background-color,color,box-shadow]",
                    isActive
                      ? "bg-frame-active text-white"
                      : "text-frame-muted hover:bg-frame-hover hover:text-frame-foreground",
                  )}
              >
                {({ isActive }) => (
                  <>
                    <NavIcon icon={icon} active={isActive} />
                    <span className="text-micro font-medium">{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-col items-center gap-2 pb-1">
        <span className="h-px w-10 bg-frame-line" />
        <Link
          to="/notifications"
          aria-label={unread > 0 ? `Notifications (${unread} non lues)` : "Notifications"}
          className={cn("relative flex size-10 items-center justify-center rounded-lg", FRAME_BUTTON)}
        >
          <Bell className="size-4" aria-hidden />
          <CountBadge count={unread} className="top-0 right-0" />
        </Link>
        <ThemeToggle className={cn("size-10 justify-center rounded-lg", FRAME_BUTTON)} />
        <AccountMenu>
          <button type="button" aria-label="Mon compte" className="flex h-14 w-[72px] items-center justify-center rounded-full">
            <span className="flex size-8 items-center justify-center rounded-full bg-frame-active text-caption font-extrabold text-frame-foreground">
              {initials(profile.data?.display_name)}
            </span>
          </button>
        </AccountMenu>
      </div>
    </aside>
  );
}

function MobileTopBar({ unread }: { unread: number }) {
  const profile = useProfile();
  return (
    <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between bg-frame px-3 text-frame-foreground md:hidden">
      <AccountMenu side="bottom">
        <button type="button" aria-label="Mon compte" className="flex size-11 items-center justify-center rounded-full">
          <span className="flex size-9 items-center justify-center rounded-full bg-frame-active text-caption font-extrabold text-frame-foreground">
            {initials(profile.data?.display_name)}
          </span>
        </button>
      </AccountMenu>
      <div className="ml-auto flex items-center">
        <Link
          to="/notifications"
          aria-label={unread > 0 ? `Notifications (${unread} non lues)` : "Notifications"}
          className="relative flex size-11 items-center justify-center rounded-lg text-frame-foreground"
        >
          <Bell className="size-4" aria-hidden />
          <CountBadge count={unread} className="top-1 right-1" />
        </Link>
        <Link to="/support" aria-label="Aide et support" className="flex size-11 items-center justify-center rounded-lg text-frame-foreground">
          <CircleHelp className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

function MobileBottomBar({ nav }: { nav: NavItem[] }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-frame-line bg-frame bg-[linear-gradient(180deg,var(--frame)_20%,#0e2a73)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {nav.filter((item) => !item.desktopOnly).map(({ to, label, icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              "flex h-[52px] flex-1 flex-col items-center justify-center gap-1 text-micro",
              isActive ? "font-medium text-white" : "text-frame-muted",
            )}
        >
          {({ isActive }) => (
            <>
              <NavIcon icon={icon} active={isActive} />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/** The credit balance, at the top right of every page. */
export function CreditsButton() {
  const balance = useBalance();
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/credits">
        <Coins data-icon="inline-start" />
        {balance.data ? formatCredits(balance.data.available) : "Crédits"}
      </Link>
    </Button>
  );
}

function PageActions() {
  return (
    <div className="relative z-20 -mt-1 mb-2 flex items-center justify-end gap-2 md:absolute md:top-3 md:right-4 md:m-0">
      <CreditsButton />
    </div>
  );
}

/** Header bar of pages with their own layout: a 60 px strip, breadcrumb on the left, actions on the right. */
export function PageHeaderBar({ children, actions, bordered = true }: {
  children: ReactNode;
  actions?: ReactNode;
  bordered?: boolean;
}) {
  return (
    <div className={cn("flex h-[60px] shrink-0 items-center gap-3 px-4 md:px-6", bordered ? "border-b" : "md:mt-1.5")}>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <span className="hidden md:contents"><CreditsButton /></span>
      </div>
    </div>
  );
}

export function AppShell() {
  useJobsFeed();
  const unread = useUnreadCount().data ?? 0;
  const switches = useModuleSwitches();
  const handle = useRouteHandle();
  const { pathname } = useLocation();
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const nav = NAV.filter((item) => !item.module || switches[item.module]);

  // A new page starts at its top.
  useEffect(() => scrollPageToTop(), [pathname]);

  return (
    <SecondaryPanelSlot.Provider value={panelSlot}>
      <div className="flex min-h-dvh w-full bg-frame md:h-dvh md:py-2 md:pr-2 md:frame-surface">
        <Rail nav={nav} unread={unread} />
        <div ref={setPanelSlot} className="hidden md:contents" />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col md:overflow-hidden md:rounded-card md:border md:panel-surface md:shadow-affordance-bordered">
            <div id={PAGE_SCROLL_ID} className="relative flex min-h-0 flex-1 flex-col pt-14 pb-[60px] md:overflow-auto md:p-0">
              {/* On phones, pages sit in a panel on the black frame (white by day, the rising blue at night). */}
              <div className="mx-2 mb-2 flex flex-1 flex-col rounded-xl panel-surface bg-fixed md:m-0 md:rounded-none md:bg-none md:bg-transparent">
                {handle.bare
                  ? <Outlet />
                  : (
                    <div className="relative flex flex-1 flex-col px-4 pt-4 pb-6 sm:px-8 md:pt-[clamp(1.25rem,5.26vh,3rem)] lg:px-10">
                      <PageActions />
                      <div className={cn("relative mx-auto flex w-full flex-1 flex-col", handle.wide ? "max-w-[1400px]" : "max-w-3xl")}>
                        <Outlet />
                      </div>
                    </div>
                  )}
              </div>
            </div>
          </div>
        </main>
        <MobileTopBar unread={unread} />
        <MobileBottomBar nav={nav} />
        <Toaster position="bottom-right" mobileOffset={{ bottom: 72 }} />
      </div>
    </SecondaryPanelSlot.Provider>
  );
}
