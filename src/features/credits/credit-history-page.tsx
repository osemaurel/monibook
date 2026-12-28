import { useInfiniteQuery } from "@tanstack/react-query";
import { Coins, History } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Skeleton } from "@/components/ui/skeleton";
import { jobKindLabel } from "@/features/jobs/job-kinds";
import { usePaymentAvailability } from "@/features/payments/api";
import { PackOffers } from "@/features/payments/offers";
import { useOffers } from "@/features/settings/public-settings";
import type { Enums } from "@/lib/database.types";
import { formatCredits, formatDateTime, formatInteger } from "@/lib/format";
import { queryKeys } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useBalance } from "./use-credits";

const PAGE_SIZE = 30;

const OPERATION_LABELS: Record<Enums<"credit_transaction_kind">, string> = {
  grant: "Ajout de crédits",
  reservation: "Réservation",
  debit: "Débit",
  release: "Remboursement",
  purchase: "Achat",
  adjustment: "Ajustement par l'équipe",
};

function operationTitle(row: { kind: Enums<"credit_transaction_kind">; job_kind: string | null; payment_label: string | null }) {
  if (row.job_kind) return jobKindLabel(row.job_kind);
  if (row.kind === "purchase") return row.payment_label ?? "Achat de crédits";
  if (row.kind === "adjustment") return "Ajustement du solde";
  return OPERATION_LABELS.grant;
}

/** Credit packs, shown only when they can really be paid online right now. */
function Recharge() {
  const offers = useOffers();
  const payment = usePaymentAvailability();
  if (!offers.data || offers.data.packs.length === 0 || payment.data !== true) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lead font-semibold">Recharger votre solde</h2>
      <PackOffers offers={offers.data} />
      <p className="text-xs text-muted-foreground">
        Les crédits sont ajoutés dès que l'opérateur confirme le paiement, même si vous fermez la page. En payant, vous
        acceptez nos <Link to="/cgv" className="underline underline-offset-4">conditions générales de vente</Link>.
      </p>
    </section>
  );
}

function amountLabel(kind: Enums<"credit_transaction_kind">, amount: number): string {
  if (kind === "debit") return `${formatCredits(Math.abs(amount))} débités`;
  return `${amount > 0 ? "+" : "−"}${formatCredits(Math.abs(amount))}`;
}

export function CreditHistoryPage() {
  const balance = useBalance();
  const history = useInfiniteQuery({
    queryKey: queryKeys.creditHistory,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from("credit_history")
        .select("id, created_at, kind, amount, balance_after, job_id, job_kind, project_id, project_name, payment_label")
        .order("id", { ascending: false })
        .range(pageParam, pageParam + PAGE_SIZE - 1);
      if (error) throw error;
      return data;
    },
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined,
  });

  const rows = history.data?.pages.flat() ?? [];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-stat font-semibold">Crédits</h1>

      <section className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3">
        <header className="flex items-center gap-2 text-body text-muted-foreground">
          <Coins className="size-4" aria-hidden /> Solde
        </header>
        <div className="flex gap-8 border-b-2 border-brand-ink pb-2 sm:w-fit sm:pr-10">
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-caption font-medium">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden /> Disponibles
            </span>
            {balance.data
              ? <span className="text-lg font-semibold tabular-nums">{formatInteger(balance.data.available)}</span>
              : <Skeleton className="h-6 w-16" />}
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-caption font-medium">
              <span className="size-1.5 rounded-full bg-muted-foreground/50" aria-hidden /> Réservés
            </span>
            {balance.data
              ? <span className="text-lg font-semibold tabular-nums">{formatInteger(balance.data.reserved)}</span>
              : <Skeleton className="h-6 w-16" />}
          </div>
        </div>
        <p className="text-caption text-muted-foreground">
          Les crédits sont réservés au lancement d'une génération, débités si elle réussit et remboursés si elle échoue.
        </p>
      </section>

      <Recharge />

      <section className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-body text-muted-foreground">
          <History className="size-4" aria-hidden /> Historique
        </h2>
        {history.isPending && <Skeleton className="h-40 w-full rounded-xl" />}
        {history.isError && <p className="text-body text-destructive">L'historique n'a pas pu être chargé.</p>}
        {history.isSuccess && rows.length === 0 && (
          <EmptyState image={ILLUSTRATIONS.credits}>Aucune opération pour le moment.</EmptyState>
        )}

        {rows.length > 0 && (
          <div className="max-w-full overflow-x-auto rounded-xl border bg-card shadow-card [scrollbar-width:thin]">
            <table className="w-full min-w-[640px] text-caption tabular-nums">
              <caption className="sr-only">Historique des crédits</caption>
              <thead className="[&_tr]:border-b">
                <tr>
                  <th className="h-9 bg-muted px-3 text-left font-medium text-muted-foreground">Opération</th>
                  <th className="h-9 bg-muted px-3 text-left font-medium text-muted-foreground">Projet</th>
                  <th className="h-9 bg-muted px-3 text-left font-medium text-muted-foreground">Date</th>
                  <th className="h-9 bg-muted px-3 text-right font-medium text-muted-foreground">Montant</th>
                  <th className="h-9 bg-muted px-3 text-right font-medium text-muted-foreground">Solde après</th>
                </tr>
              </thead>
              <tbody className="[&_tr:last-child]:border-0">
                {rows.map((row) => {
                  const kind = row.kind!;
                  const amount = Number(row.amount);
                  return (
                    <tr key={row.id} className="border-b">
                      <td className="px-3 py-2.5 align-top">
                        <span className="block text-body font-medium">
                          {operationTitle({ kind, job_kind: row.job_kind, payment_label: row.payment_label })}
                        </span>
                        <span className="text-muted-foreground">{OPERATION_LABELS[kind]}</span>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        {row.project_name
                          ? (
                            <Link to={`/projets/${row.project_id}`} className="underline-offset-4 hover:underline">
                              {row.project_name}
                            </Link>
                          )
                          : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap text-muted-foreground">
                        {formatDateTime(row.created_at!)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2.5 text-right align-top text-body font-semibold whitespace-nowrap",
                          amount > 0 && kind !== "debit" && "text-success",
                        )}
                      >
                        {amountLabel(kind, amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-muted-foreground">
                        {formatCredits(Number(row.balance_after))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {history.hasNextPage && (
          <Button variant="secondary" className="self-center" onClick={() => history.fetchNextPage()} disabled={history.isFetchingNextPage}>
            {history.isFetchingNextPage ? "Chargement…" : "Afficher les opérations précédentes"}
          </Button>
        )}
      </section>
    </div>
  );
}
