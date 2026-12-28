import { Loader2 } from "lucide-react";
import { lazy, Suspense } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { Illustration } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Button } from "@/components/ui/button";
import { usePaymentAvailability } from "@/features/payments/api";
import { AccessOfferCard } from "@/features/payments/offers";
import { useLegal, useOffers } from "@/features/settings/public-settings";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./auth-provider";
import { useProfile } from "./use-profile";

// Visitors who are not signed in see the public home page at "/".
const LandingPage = lazy(async () => ({ default: (await import("@/features/public/landing-page")).LandingPage }));

export function FullScreenLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-label="Chargement">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!session) {
    if (location.pathname === "/") {
      return (
        <Suspense fallback={<FullScreenLoader />}>
          <LandingPage />
        </Suspense>
      );
    }
    return <Navigate to="/connexion" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

function GateLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      <p className="text-lg font-semibold tracking-tight">Monibook</p>
      {children}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
        <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>Se déconnecter</Button>
      </div>
    </div>
  );
}

/** A blocked account: no access to anything, whatever has_access says. */
function BlockedAccount() {
  const legal = useLegal();
  return (
    <GateLayout>
      <p className="max-w-sm">Votre compte est suspendu.</p>
      {legal.data?.email && (
        <p className="max-w-sm text-sm text-muted-foreground">
          Pour toute question, écrivez-nous à{" "}
          <a href={`mailto:${legal.data.email}`} className="underline underline-offset-4">{legal.data.email}</a>.
        </p>
      )}
    </GateLayout>
  );
}

/** Signed in without access: the access offer, when it can be paid online right now. */
function AccessGate({ email }: { email: string | undefined }) {
  const offers = useOffers();
  const payment = usePaymentAvailability();
  if (offers.isPending || payment.isPending) return <FullScreenLoader />;
  const sellable = offers.data && payment.data === true;

  return (
    <GateLayout>
      <Illustration image={ILLUSTRATIONS.access} sizes="320px" className="aspect-video w-full max-w-80 rounded-xl" />
      <p className="max-w-sm">
        Votre compte <strong className="[overflow-wrap:anywhere]">{email}</strong> est bien créé
        {sellable ? ". Activez votre accès pour commencer." : ", mais votre accès à Monibook n'est pas encore actif."}
      </p>
      {sellable && (
        <div className="flex w-full max-w-sm flex-col gap-2">
          <AccessOfferCard offers={offers.data!} />
          <p className="text-xs text-muted-foreground">
            En payant, vous acceptez nos{" "}
            <Link to="/cgv" className="underline underline-offset-4">conditions générales de vente</Link>.
          </p>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Une question ? <Link to="/support" className="underline underline-offset-4">Contactez le support</Link>.
      </p>
    </GateLayout>
  );
}

/** Access is binary: has_access true or false. There is no plan level to check. */
export function RequireAccess() {
  const profile = useProfile();
  const { session } = useAuth();
  if (profile.isPending) return <FullScreenLoader />;
  if (profile.isError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <p>Votre compte n'a pas pu être chargé. Vérifiez votre connexion.</p>
        <Button variant="outline" onClick={() => profile.refetch()}>Réessayer</Button>
      </div>
    );
  }
  if (profile.data.blocked_at) return <BlockedAccount />;
  if (!profile.data.has_access) return <AccessGate email={session?.user.email} />;
  return <Outlet />;
}
