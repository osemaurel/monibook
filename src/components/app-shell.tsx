import { Bell, Coins, Compass, FolderOpen, LayoutDashboard, LogOut, ShieldCheck } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useIsAdmin } from "@/features/admin/api";
import { useBalance } from "@/features/credits/use-credits";
import { useJobsFeed } from "@/features/jobs/use-jobs";
import { useUnreadCount } from "@/features/notifications/api";
import { useModuleSwitches } from "@/features/settings/public-settings";
import { formatCredits } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard, end: true },
  { to: "/projets", label: "Projets", icon: FolderOpen, end: false },
  { to: "/niches", label: "Niches", icon: Compass, end: false, module: "niches" as const },
  { to: "/credits", label: "Crédits", icon: Coins, end: false },
];

const FOOTER_LINKS = [
  { to: "/support", label: "Aide et support" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/cgv", label: "CGV" },
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/confidentialite", label: "Confidentialité" },
];

function NotificationBell() {
  const unread = useUnreadCount();
  const count = unread.data ?? 0;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="relative"
      aria-label={count > 0 ? `Notifications (${count} non lues)` : "Notifications"}
      asChild
    >
      <Link to="/notifications">
        <Bell />
        {count > 0 && (
          <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-medium text-primary-foreground">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}

export function AppShell() {
  useJobsFeed();
  const balance = useBalance();
  const isAdmin = useIsAdmin();
  const switches = useModuleSwitches();
  const nav = NAV.filter((item) => !item.module || switches[item.module]);

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
          <Link to="/" className="font-semibold tracking-tight">Monibook</Link>
          <nav className="ml-4 hidden gap-1 md:flex" aria-label="Navigation principale">
            {nav.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn("rounded-md px-3 py-1.5 text-sm", isActive ? "bg-muted font-medium" : "text-muted-foreground")}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <Link to="/credits" className="ml-auto rounded-full border px-3 py-1 text-sm whitespace-nowrap tabular-nums">
            {balance.data ? formatCredits(balance.data.available) : "…"}
          </Link>
          <div className="flex items-center">
            <NotificationBell />
            {isAdmin.data && (
              <Button variant="ghost" size="icon" aria-label="Administration" asChild>
                <Link to="/admin"><ShieldCheck /></Link>
              </Button>
            )}
            <Button variant="ghost" size="icon" aria-label="Se déconnecter" onClick={() => supabase.auth.signOut()}>
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 pb-6">
        <Outlet />
      </main>

      <footer className="mx-auto max-w-3xl px-4 pb-24 md:pb-10">
        <nav aria-label="Liens utiles" className="flex flex-wrap gap-x-4 gap-y-2 border-t pt-4 text-xs text-muted-foreground">
          {FOOTER_LINKS.map(({ to, label }) => (
            <Link key={to} to={to} className="underline-offset-4 hover:underline">{label}</Link>
          ))}
        </nav>
      </footer>

      <nav
        className={cn(
          "fixed inset-x-0 bottom-0 z-10 grid border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden",
          nav.length === 4 ? "grid-cols-4" : "grid-cols-3",
        )}
        aria-label="Navigation principale"
      >
        {nav.map(({ to, label, short, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn("flex flex-col items-center gap-0.5 py-2 text-xs", isActive ? "font-medium text-foreground" : "text-muted-foreground")}
          >
            <Icon className="size-5" aria-hidden />
            {short ?? label}
          </NavLink>
        ))}
      </nav>
      <Toaster position="top-center" />
    </div>
  );
}
