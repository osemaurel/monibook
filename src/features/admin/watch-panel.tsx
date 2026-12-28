import { Play, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { isDemoSource } from "@/features/market/ads";
import { inMarket, MARKET_CODES, marketName } from "@/features/market/markets";
import { formatDateTime, formatInteger } from "@/lib/format";
import {
  adminKeys,
  useAddWatchKeyword,
  useDeleteWatchKeyword,
  useRequestWatchRun,
  useSetKeywordActive,
  useUpdateWatchConfig,
  useWatchConfig,
  useWatchKeywords,
  useWatchRuns,
  WATCH_BOUNDS,
  type WatchBoundKey,
  type WatchConfig,
  type WatchRun,
} from "./api";

const RUN_STATUS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  running: { label: "En cours", variant: "secondary" },
  done: { label: "Terminée", variant: "default" },
  partial: { label: "Poursuivie au passage suivant", variant: "outline" },
  failed: { label: "Échec", variant: "destructive" },
};

function plural(n: number, one: string, many: string) {
  return `${formatInteger(n)} ${n > 1 ? many : one}`;
}

function BoundsForm({ config }: { config: WatchConfig }) {
  const update = useUpdateWatchConfig();
  const initial = () =>
    Object.fromEntries(WATCH_BOUNDS.map((b) => [b.key, String(config[b.key])])) as Record<WatchBoundKey, string>;
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<WatchBoundKey, string>>>({});
  // Reloaded settings (after saving) become the new starting point.
  const updatedAt = config.updated_at;
  useEffect(() => setValues(initial()), [updatedAt]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Partial<Record<WatchBoundKey, string>> = {};
    const patch: Partial<Record<WatchBoundKey, number>> = {};
    for (const bound of WATCH_BOUNDS) {
      const raw = values[bound.key].trim();
      const value = Number(raw);
      if (!/^\d+$/.test(raw) || value < bound.min || value > bound.max) {
        found[bound.key] = `Entre ${formatInteger(bound.min)} et ${formatInteger(bound.max)}.`;
      } else patch[bound.key] = value;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update.mutate(patch, {
      onSuccess: () => toast.success("Bornes de la collecte enregistrées."),
      onError: () => toast.error("Les bornes n'ont pas pu être enregistrées."),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        {WATCH_BOUNDS.map((bound) => (
          <Field key={bound.key} data-invalid={!!errors[bound.key]}>
            <FieldLabel htmlFor={bound.key}>{bound.label}{bound.unit && ` (${bound.unit})`}</FieldLabel>
            <Input
              id={bound.key}
              inputMode="numeric"
              value={values[bound.key]}
              aria-invalid={!!errors[bound.key]}
              onChange={(e) => setValues((v) => ({ ...v, [bound.key]: e.target.value }))}
            />
            {errors[bound.key] ? <FieldError>{errors[bound.key]}</FieldError> : (
              <FieldDescription>De {formatInteger(bound.min)} à {formatInteger(bound.max)}.</FieldDescription>
            )}
          </Field>
        ))}
      </FieldGroup>
      <Button type="submit" variant="outline" disabled={update.isPending}>
        {update.isPending ? "Enregistrement…" : "Enregistrer les bornes"}
      </Button>
    </form>
  );
}

function RunItem({ run }: { run: WatchRun }) {
  const status = RUN_STATUS[run.status] ?? RUN_STATUS.done;
  const counts = [
    plural(run.keywords_collected, "mot-clé collecté", "mots-clés collectés"),
    plural(run.ads_new, "nouvelle publicité", "nouvelles publicités"),
    plural(run.ads_updated, "mise à jour", "mises à jour"),
    plural(run.ads_rechecked, "revérifiée", "revérifiées"),
    plural(run.creatives_copied, "créative copiée", "créatives copiées"),
    ...(run.creatives_failed > 0 ? [plural(run.creatives_failed, "créative non copiée", "créatives non copiées")] : []),
    plural(run.niches_refreshed, "niche mise à jour", "niches mises à jour"),
  ];
  return (
    <li className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{formatDateTime(run.started_at)}</span>
        <span className="text-muted-foreground">{run.trigger === "admin" ? "Lancée à la main" : "Planifiée"}</span>
        <Badge variant={status.variant}>{status.label}</Badge>
        {isDemoSource(run.source) && <Badge variant="secondary">Démonstration</Badge>}
      </div>
      <p className="text-xs text-muted-foreground">{counts.join(" · ")}</p>
      {run.error_message && <p className="text-xs text-destructive">{run.error_message}</p>}
    </li>
  );
}

function KeywordsSection() {
  const keywords = useWatchKeywords();
  const add = useAddWatchKeyword();
  const setActive = useSetKeywordActive();
  const remove = useDeleteWatchKeyword();
  const [keyword, setKeyword] = useState("");
  const [country, setCountry] = useState("CI");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = keyword.trim().replace(/\s+/g, " ");
    if (value.length < 2 || value.length > 80) return setError("Un mot-clé fait entre 2 et 80 caractères.");
    setError(null);
    add.mutate({ keyword: value, country }, {
      onSuccess: () => {
        setKeyword("");
        toast.success(`« ${value} » est suivi ${inMarket(country)}.`);
      },
      onError: (e) => setError(e instanceof Error && e.message.startsWith("Ce mot-clé") ? e.message : "Le mot-clé n'a pas pu être ajouté."),
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="font-medium">Mots-clés suivis</h3>
        <p className="text-xs text-muted-foreground">
          Chaque mot-clé est cherché dans la bibliothèque publicitaire du marché indiqué. Les mots-clés des niches sont
          ajoutés d'eux-mêmes.
        </p>
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Field data-invalid={!!error} className="flex-1">
          <FieldLabel htmlFor="new-keyword" className="sr-only">Mot-clé</FieldLabel>
          <Input id="new-keyword" placeholder="Ex. : formation couture" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          {error && <FieldError>{error}</FieldError>}
        </Field>
        <Select value={country} onValueChange={setCountry}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Marché du mot-clé"><SelectValue /></SelectTrigger>
          <SelectContent>
            {MARKET_CODES.map((code) => <SelectItem key={code} value={code}>{marketName(code)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="submit" disabled={add.isPending}>Ajouter</Button>
      </form>

      {keywords.isPending && <Skeleton className="h-20 w-full" />}
      {keywords.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucun mot-clé suivi.</p>}
      <ul className="flex flex-col gap-2">
        {keywords.data?.map((k) => (
          <li key={k.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0"
              checked={k.active}
              aria-label={`Collecter « ${k.keyword} »`}
              onChange={(e) => setActive.mutate({ id: k.id, active: e.target.checked })}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="font-medium [overflow-wrap:anywhere]">
                {k.keyword} <span className="font-normal text-muted-foreground">· {marketName(k.country)}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {k.niche && `Niche « ${k.niche.name} » · `}
                {k.last_collected_at
                  ? `Collecté le ${formatDateTime(k.last_collected_at)} · ${plural(k.last_result_count ?? 0, "publicité", "publicités")}${
                    isDemoSource(k.last_source) ? " (démonstration)" : ""
                  }`
                  : "Jamais collecté"}
                {!k.active && " · en pause"}
              </p>
              {k.last_error && <p className="text-xs text-destructive">{k.last_error}</p>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Ne plus suivre « ${k.keyword} »`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(k.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Market watch: schedule on/off, « Lancer maintenant », bounds, keywords and the latest runs. */
export function WatchPanel() {
  const config = useWatchConfig();
  const runs = useWatchRuns(!!config.data?.run_requested_at);
  const update = useUpdateWatchConfig();
  const requestRun = useRequestWatchRun();
  const queryClient = useQueryClient();

  // When a requested run is over, the keywords and niches it measured are read again.
  const requested = config.data?.run_requested_at ?? null;
  const previous = useRef(requested);
  useEffect(() => {
    if (previous.current && !requested) {
      queryClient.invalidateQueries({ queryKey: adminKeys.keywords });
      queryClient.invalidateQueries({ queryKey: adminKeys.runs });
      queryClient.invalidateQueries({ queryKey: ["niches"] });
    }
    previous.current = requested;
  }, [requested, queryClient]);

  if (config.isPending) return <Skeleton className="h-64 w-full" />;
  if (config.isError) return <p className="text-sm text-destructive">Les réglages de la veille n'ont pas pu être chargés.</p>;
  const c = config.data;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={c.enabled}
            disabled={update.isPending}
            onChange={(e) =>
              update.mutate({ enabled: e.target.checked }, {
                onError: () => toast.error("Le réglage n'a pas pu être enregistré."),
              })}
          />
          <span className="flex flex-col">
            <span className="font-medium">Collecte planifiée active</span>
            <span className="text-xs text-muted-foreground">
              Vérifiée toutes les 15 minutes : seuls les mots-clés, publicités et niches arrivés à échéance sont traités.
            </span>
          </span>
        </label>
        <Button
          type="button"
          disabled={!c.enabled || requestRun.isPending || !!c.run_requested_at}
          onClick={() =>
            requestRun.mutate(undefined, {
              onSuccess: () => toast.success("Collecte demandée : elle démarre dans quelques secondes."),
              onError: () => toast.error("La collecte n'a pas pu être lancée."),
            })}
        >
          <Play /> {c.run_requested_at ? "Collecte en cours…" : "Lancer maintenant"}
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-medium">Dernières collectes</h3>
        {runs.isPending && <Skeleton className="h-20 w-full" />}
        {runs.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucune collecte pour l'instant.</p>}
        <ul className="flex flex-col gap-2">{runs.data?.map((run) => <RunItem key={run.id} run={run} />)}</ul>
      </section>

      <KeywordsSection />

      <section className="flex flex-col gap-3">
        <h3 className="font-medium">Bornes de la collecte</h3>
        <BoundsForm config={c} />
      </section>
    </div>
  );
}
