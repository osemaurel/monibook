import { Link, Outlet } from "react-router";
import { BrandLogo } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { FullScreenLoader } from "@/features/auth/guards";
import { useProfile } from "@/features/auth/use-profile";
import { supabase } from "@/lib/supabase";
import { AppShell } from "./app-shell";

/**
 * Screens a signed-in member reaches with or without access (support, return from payment): inside
 * the application when the access is active, in a bare page otherwise.
 */
export function MemberShell() {
  const profile = useProfile();
  if (profile.isPending) return <FullScreenLoader />;
  if (profile.data?.has_access && !profile.data.blocked_at) return <AppShell />;
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <Link to="/" aria-label="Monibook"><BrandLogo /></Link>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => supabase.auth.signOut()}>
            Se déconnecter
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>
      <Toaster position="top-center" />
    </div>
  );
}
