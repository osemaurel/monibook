import { useQueryClient } from "@tanstack/react-query";
import { Clock, Loader2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Illustration } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCredits, formatDateTime, formatFcfa } from "@/lib/format";
import { queryKeys } from "@/lib/query-client";
import { usePayment } from "./api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLOW_AFTER_MS = 2 * 60_000;

/**
 * Back from the payment page. This screen only reads the payment: it is the provider's verified
 * notification, on the server, that marks it paid and adds the credits.
 */
export function PaymentReturnPage() {
  const [params] = useSearchParams();
  const raw = params.get("paiement");
  const id = raw && UUID.test(raw) ? raw.toLowerCase() : null;
  const payment = usePayment(id);
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const status = payment.data?.status;

  useEffect(() => {
    if (status !== "pending") return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Once confirmed, everything that depends on the purchase is read again.
  useEffect(() => {
    if (status !== "paid") return;
    queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    queryClient.invalidateQueries({ queryKey: queryKeys.balance });
    queryClient.invalidateQueries({ queryKey: queryKeys.creditHistory });
  }, [status, queryClient]);

  if (id === null || (payment.isSuccess && payment.data === null)) {
    return (
      <Outcome icon={<XCircle className="size-8 text-muted-foreground" />} title="Paiement introuvable">
        <p>Ce lien ne correspond à aucun de vos paiements.</p>
        <Button asChild variant="outline"><Link to="/">Retour à l'accueil</Link></Button>
      </Outcome>
    );
  }
  if (payment.isPending) return <Skeleton className="h-56 w-full" />;
  if (payment.isError) {
    return (
      <Outcome icon={<XCircle className="size-8 text-muted-foreground" />} title="Suivi indisponible">
        <p>Votre paiement n'a pas pu être lu. Vérifiez votre connexion.</p>
        <Button variant="outline" onClick={() => payment.refetch()}>Réessayer</Button>
      </Outcome>
    );
  }

  const p = payment.data!;
  const summary = (
    <p className="text-sm text-muted-foreground">
      {p.label} · {formatFcfa(p.amount_fcfa)} · {formatDateTime(p.created_at)}
    </p>
  );

  if (p.status === "paid") {
    return (
      <Outcome
        icon={(
          <Illustration
            image={p.grants_access ? ILLUSTRATIONS.access : ILLUSTRATIONS.credits}
            sizes="384px"
            className="mb-2 aspect-video w-full rounded-xl"
          />
        )}
        title="Paiement confirmé"
      >
        {summary}
        <p>
          {p.grants_access ? "Votre accès à Monibook est actif." : "Votre solde est rechargé."}
          {p.credits > 0 && ` ${formatCredits(p.credits)} ${p.credits > 1 ? "ont été ajoutés" : "a été ajouté"} à votre solde.`}
          {" "}Un reçu vous est envoyé par e-mail.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild><Link to="/">{p.grants_access ? "Commencer" : "Retour au tableau de bord"}</Link></Button>
          <Button asChild variant="outline"><Link to="/credits">Voir mes crédits</Link></Button>
        </div>
      </Outcome>
    );
  }

  if (p.status === "pending") {
    const slow = now - new Date(p.created_at).getTime() > SLOW_AFTER_MS;
    return (
      <Outcome icon={<Clock className="size-8 text-muted-foreground" />} title="Paiement en attente de confirmation">
        {summary}
        <p className="flex items-center gap-2">
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
          Nous attendons la confirmation de l'opérateur. Cette page se met à jour toute seule.
        </p>
        <p className="text-sm text-muted-foreground">
          Vous pouvez la fermer sans risque : dès que le paiement est confirmé, il est enregistré et vous
          recevez un e-mail.
        </p>
        {slow && (
          <p className="text-sm">
            La confirmation prend plus de temps que prévu. Si votre compte a été débité, écrivez-nous depuis le{" "}
            <Link to="/support" className="underline underline-offset-4">support</Link> en indiquant l'heure du paiement.
          </p>
        )}
      </Outcome>
    );
  }

  return (
    <Outcome
      icon={<XCircle className="size-8 text-destructive" />}
      title={p.status === "cancelled" ? "Paiement annulé ou expiré" : "Le paiement n'a pas abouti"}
    >
      {summary}
      <p>
        {p.failure_reason === "amount_mismatch"
          ? "Le montant reçu ne correspond pas à l'offre. Notre équipe vérifie ce paiement : contactez le support pour le régulariser."
          : "Aucun crédit n'a été ajouté. Vous pouvez relancer l'achat quand vous le souhaitez."}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild><Link to={p.grants_access ? "/" : "/credits"}>Réessayer</Link></Button>
        <Button asChild variant="outline"><Link to="/support">Contacter le support</Link></Button>
      </div>
    </Outcome>
  );
}

function Outcome({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-md py-6">
      <CardHeader className="items-center text-center">
        {icon}
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription className="sr-only">Suivi de votre paiement</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-center">{children}</CardContent>
    </Card>
  );
}
