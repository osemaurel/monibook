import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { jobKindLabel } from "@/features/jobs/job-kinds";
import { formatDateTime, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Monitoring, useMonitoring } from "./back-office-api";

const CRON_LABELS: Record<string, string> = {
  "job-run-dispatch": "Exécution des générations",
  "cron-history-cleanup": "Nettoyage de l'historique des tâches",
  "market-watch-dispatch": "Veille concurrentielle",
  "email-dispatch": "Envoi des e-mails",
  "monitoring-check": "Alertes de supervision",
};

function Stat({ label, value, alert = false }: { label: string; value: number | string; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border bg-card shadow-card p-3">
      <span className="flex items-center gap-1.5 text-caption font-medium">
        <span className={cn("size-1.5 rounded-full", alert ? "bg-destructive" : "bg-success")} aria-hidden />
        {label}
      </span>
      <span className={cn("text-lg font-semibold tabular-nums", alert && "text-destructive")}>{value}</span>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

function Jobs({ m }: { m: Monitoring }) {
  return (
    <Section title="Générations" description="Sur les dernières 24 heures. Une génération bloquée n'a plus donné signe de vie depuis 15 minutes.">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="réussies" value={formatInteger(m.jobs_24h.done)} />
        <Stat label="en échec" value={formatInteger(m.jobs_24h.failed)} alert={m.jobs_24h.failed > 0} />
        <Stat label="bloquées" value={formatInteger(m.stuck_jobs.length)} alert={m.stuck_jobs.length > 0} />
      </div>
      {m.failed_jobs_24h.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {m.failed_jobs_24h.map((f) => (
            <li key={`${f.kind}-${f.error_code}`} className="flex items-start justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p>{jobKindLabel(f.kind)}</p>
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {f.error_code ?? "sans code"} · dernier échec {formatDateTime(f.last_at)}
                </p>
              </div>
              <Badge variant="destructive" className="shrink-0">{formatInteger(f.count)}</Badge>
            </li>
          ))}
        </ul>
      )}
      {m.stuck_jobs.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {m.stuck_jobs.map((j) => (
            <li key={j.id} className="px-3 py-2">
              <p>{jobKindLabel(j.kind)} · {j.status === "queued" ? "en attente" : "en cours"}</p>
              <p className="text-xs text-muted-foreground">
                Créée le {formatDateTime(j.created_at)}
                {j.heartbeat_at && ` · dernier signe ${formatDateTime(j.heartbeat_at)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Crons({ m }: { m: Monitoring }) {
  return (
    <Section title="Tâches planifiées" description="Échecs comptés sur 24 heures.">
      <ul className="divide-y rounded-lg border text-sm">
        {m.crons.map((c) => (
          <li key={c.jobname} className="flex flex-col gap-1 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{CRON_LABELS[c.jobname] ?? c.jobname}</span>
              {!c.active && <Badge variant="outline">Désactivée</Badge>}
              {c.failures_24h > 0 && <Badge variant="destructive">{formatInteger(c.failures_24h)} échec{c.failures_24h > 1 ? "s" : ""}</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">
              {c.schedule} · {c.last_run ? `dernier passage ${formatDateTime(c.last_run)}` : "jamais exécutée"}
            </p>
            {c.last_error && <p className="text-xs text-destructive [overflow-wrap:anywhere]">{c.last_error.slice(0, 300)}</p>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Money({ m }: { m: Monitoring }) {
  return (
    <Section
      title="Paiements"
      description="Un paiement en attente depuis plus d'une heure n'a pas reçu de notification vérifiée : à contrôler chez l'opérateur."
    >
      <div className="grid grid-cols-3 gap-2">
        <Stat label="payés (24 h)" value={formatInteger(m.payments.paid_24h)} />
        <Stat label="en échec (24 h)" value={formatInteger(m.payments.failed_24h)} alert={m.payments.failed_24h > 0} />
        <Stat label="en attente > 1 h" value={formatInteger(m.payments.pending_over_1h)} alert={m.payments.pending_over_1h > 0} />
      </div>
      <p className="text-xs text-muted-foreground">
        Notifications reçues (24 h) : {formatInteger(m.webhooks_24h.verified)} vérifiée{m.webhooks_24h.verified > 1 ? "s" : ""},{" "}
        <span className={cn(m.webhooks_24h.rejected > 0 && "text-destructive")}>
          {formatInteger(m.webhooks_24h.rejected)} rejetée{m.webhooks_24h.rejected > 1 ? "s" : ""}
        </span>
        {m.webhooks_24h.last_at && ` · dernière ${formatDateTime(m.webhooks_24h.last_at)}`}.
      </p>
    </Section>
  );
}

function Outbox({ m }: { m: Monitoring }) {
  return (
    <Section title="E-mails et support">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="e-mails en file" value={formatInteger(m.emails.waiting)} />
        <Stat label="e-mails en échec" value={formatInteger(m.emails.failed)} alert={m.emails.failed > 0} />
        <Stat label="demandes à traiter" value={formatInteger(m.tickets_open)} alert={m.tickets_open > 0} />
      </div>
      {m.emails.oldest_waiting && (
        <p className="text-xs text-muted-foreground">Plus ancien e-mail en file : {formatDateTime(m.emails.oldest_waiting)}.</p>
      )}
    </Section>
  );
}

export function MonitoringPanel() {
  const monitoring = useMonitoring();
  if (monitoring.isPending) return <Skeleton className="h-64 w-full" />;
  if (monitoring.isError) return <p className="text-sm text-destructive">{monitoring.error.message}</p>;
  const m = monitoring.data;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Mis à jour chaque minute. Les administrateurs sont alertés par notification et e-mail, une fois par heure au plus.
        </p>
        <Button variant="outline" size="icon" aria-label="Actualiser" disabled={monitoring.isFetching} onClick={() => monitoring.refetch()}>
          <RefreshCw className={cn(monitoring.isFetching && "animate-spin")} />
        </Button>
      </div>
      <Jobs m={m} />
      <Money m={m} />
      <Outbox m={m} />
      <Crons m={m} />
    </div>
  );
}
