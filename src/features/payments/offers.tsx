import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MODULE_KEYS, MODULE_LABELS, type Offers, useModuleSwitches } from "@/features/settings/public-settings";
import { formatCredits, formatFcfa } from "@/lib/format";
import { useCheckout } from "./api";

/** What the access includes: the modules switched on, and the credits given with it. */
export function AccessIncludes({ offers }: { offers: Offers }) {
  const switches = useModuleSwitches();
  const items = [
    ...MODULE_KEYS.filter((key) => switches[key]).map((key) => MODULE_LABELS[key]),
    ...(offers.access.credits > 0 ? [`${formatCredits(offers.access.credits)} offerts pour démarrer`] : []),
  ];
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          {item}
        </li>
      ))}
    </ul>
  );
}

function checkoutError(error: Error) {
  toast.error(error.message);
}

/** The access offer with its pay button. Shown only when online payment is available. */
export function AccessOfferCard({ offers }: { offers: Offers }) {
  const checkout = useCheckout();
  const price = formatFcfa(offers.access.price_fcfa);
  return (
    <Card className="w-full text-left">
      <CardHeader>
        <CardTitle>Accès à Monibook</CardTitle>
        <CardDescription>Paiement unique de {price}, sans abonnement.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <AccessIncludes offers={offers} />
        <p className="text-xs text-muted-foreground">
          Chaque génération consomme des crédits, dont le coût est affiché avant chaque action. Vous pourrez
          recharger votre solde à tout moment.
        </p>
        <Button
          onClick={() => checkout.mutate("access", { onError: checkoutError })}
          disabled={checkout.isPending || checkout.isSuccess}
        >
          {checkout.isPending || checkout.isSuccess
            ? <><Loader2 className="animate-spin" /> Ouverture du paiement…</>
            : `Payer ${price}`}
        </Button>
        <p className="text-xs text-muted-foreground">
          Vous êtes redirigé vers notre page de paiement sécurisée. Votre accès est activé dès que l'opérateur
          confirme le paiement.
        </p>
      </CardContent>
    </Card>
  );
}

/** Credit packs, each with its own buy button. */
export function PackOffers({ offers }: { offers: Offers }) {
  const checkout = useCheckout();
  if (offers.packs.length === 0) return null;
  const pending = checkout.isPending || checkout.isSuccess ? checkout.variables : undefined;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {offers.packs.map((pack) => {
        const offer = `pack:${pack.id}`;
        return (
          <li key={pack.id} className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
            <div>
              <p className="font-medium">{pack.label}</p>
              <p className="text-sm text-muted-foreground">
                {formatCredits(pack.credits)} pour {formatFcfa(pack.price_fcfa)}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => checkout.mutate(offer, { onError: checkoutError })}
              disabled={pending !== undefined}
            >
              {pending === offer
                ? <><Loader2 className="animate-spin" /> Ouverture du paiement…</>
                : `Acheter · ${formatFcfa(pack.price_fcfa)}`}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
