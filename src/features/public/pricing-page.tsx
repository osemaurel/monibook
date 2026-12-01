import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useCreditCosts } from "@/features/credits/use-credits";
import { BILLABLE_JOB_KINDS, jobKindLabel } from "@/features/jobs/job-kinds";
import { AccessIncludes } from "@/features/payments/offers";
import { MODULE_KEYS, MODULE_LABELS, moduleOfKind, useModuleSwitches, useOffers } from "@/features/settings/public-settings";
import { formatCredits, formatFcfa } from "@/lib/format";
import { usePageMeta } from "./public-layout";

/** "Textes : page de vente" -> "Page de vente": the group title already names the module. */
function shortLabel(kind: string): string {
  const label = jobKindLabel(kind).replace(/^Textes : /, "");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Every price in one place: access, packs, and what each generation costs in credits. */
export function PricingPage() {
  usePageMeta("Tarifs · Monibook", "Les tarifs de Monibook : un accès sans abonnement, des packs de crédits et le coût de chaque génération.");
  const { session } = useAuth();
  const offers = useOffers();
  const costs = useCreditCosts();
  const switches = useModuleSwitches();

  const groups = MODULE_KEYS.filter((key) => switches[key]).map((key) => ({
    key,
    rows: BILLABLE_JOB_KINDS.filter((kind) => moduleOfKind(kind) === key && costs.data?.[kind]).map((kind) => ({
      kind,
      cost: costs.data![kind],
    })),
  })).filter((g) => g.rows.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-caption font-medium tracking-[0.12em] text-brand-ink uppercase">[ Tarifs ]</p>
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-[40px]">Un accès, sans abonnement</h1>
        <p className="max-w-lg text-body text-muted-foreground">Un accès payé une fois, puis des crédits consommés à chaque génération.</p>
      </div>

      {offers.isPending && <Skeleton className="h-48 w-full" />}
      {offers.data && (
        <>
          <Card className="border-brand ring-1 ring-brand">
            <CardHeader>
              <CardTitle>Accès à Monibook · {formatFcfa(offers.data.access.price_fcfa)}</CardTitle>
              <CardDescription>Paiement unique, sans abonnement.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <AccessIncludes offers={offers.data} />
              <Button asChild className="self-start">
                <Link to={session ? "/" : "/inscription"}>{session ? "Mon espace" : "Créer mon compte"}</Link>
              </Button>
            </CardContent>
          </Card>

          {offers.data.packs.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-lead font-semibold">Packs de crédits</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {offers.data.packs.map((pack) => (
                  <li key={pack.id} className="flex flex-col gap-1 rounded-card border bg-card p-4">
                    <p className="text-caption text-muted-foreground">{pack.label}</p>
                    <p className="text-stat font-semibold tabular-nums">{formatFcfa(pack.price_fcfa)}</p>
                    <p className="text-body text-muted-foreground">{formatCredits(pack.credits)}</p>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Les packs s'achètent depuis votre espace, une fois l'accès activé.</p>
            </section>
          )}
        </>
      )}

      {groups.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lead font-semibold">Coût de chaque génération</h2>
          <p className="text-sm text-muted-foreground">
            Le coût est rappelé avant chaque lancement. Les crédits sont réservés au lancement, débités si la
            génération réussit et rendus si elle échoue.
          </p>
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">{MODULE_LABELS[group.key]}</h3>
              <ul className="divide-y rounded-xl border bg-card text-body">
                {group.rows.map((row) => (
                  <li key={row.kind} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>{shortLabel(row.kind)}</span>
                    <span className="shrink-0 tabular-nums">{formatCredits(row.cost)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
