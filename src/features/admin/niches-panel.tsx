import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { FilterPills } from "@/components/filters";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { MARKET_CODES, MARKET_GROUPS, marketName } from "@/features/market/markets";
import type { Niche } from "@/features/niches/api";
import { ScoreBadge, ScoreReasons } from "@/features/niches/score";
import { LANGUAGE_LABELS } from "@/features/projects/project";
import { formatFcfaRange, formatInteger } from "@/lib/format";
import { type AdminNiche, useAdminNiches, useDeleteNiche, useSaveNiche, useSetNicheStatus } from "./api";
import { MAX_KEYWORDS, nicheDefaults, NicheFormSchema, type NicheFormValues, toNicheFields } from "./niche-form";

function NicheForm({ niche, onDone }: { niche?: Niche; onDone(): void }) {
  const save = useSaveNiche();
  const form = useForm<NicheFormValues>({ resolver: zodResolver(NicheFormSchema), defaultValues: nicheDefaults(niche) });
  const { errors } = form.formState;

  const submit = form.handleSubmit((values) => {
    const fields = toNicheFields(values);
    const remeasured = niche &&
      (niche.market !== fields.market || niche.keywords.join("|") !== fields.keywords.join("|"));
    save.mutate({ id: niche?.id, fields }, {
      onSuccess: () => {
        toast.success(
          remeasured
            ? "Niche enregistrée. Ses recherches ont changé : elles seront mesurées de nouveau à la prochaine collecte."
            : "Niche enregistrée.",
        );
        onDone();
      },
      onError: () => toast.error("La niche n'a pas pu être enregistrée."),
    });
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="niche-name">Nom</FieldLabel>
          <Input id="niche-name" aria-invalid={!!errors.name} {...form.register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="niche-description">Description</FieldLabel>
          <Textarea id="niche-description" rows={2} {...form.register("description")} />
          <FieldError errors={[errors.description]} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.market}>
            <FieldLabel htmlFor="niche-market">Pays des recherches</FieldLabel>
            <Controller
              control={form.control}
              name="market"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="niche-market" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MARKET_CODES.map((code) => <SelectItem key={code} value={code}>{marketName(code)}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldDescription>La tendance des recherches est mesurée dans ce pays.</FieldDescription>
            <FieldError errors={[errors.market]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="niche-language">Langue</FieldLabel>
            <Controller
              control={form.control}
              name="language"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="niche-language" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(LANGUAGE_LABELS) as ("fr" | "en")[]).map((value) => (
                      <SelectItem key={value} value={value}>{LANGUAGE_LABELS[value]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>
        <Field data-invalid={!!errors.keywords}>
          <FieldLabel htmlFor="niche-keywords">Recherches mesurées</FieldLabel>
          <Textarea id="niche-keywords" rows={3} placeholder="Un mot-clé par ligne" {...form.register("keywords")} />
          <FieldDescription>
            {MAX_KEYWORDS} au maximum, tels qu'on les cherche dans ce pays. Ils sont suivis dans la veille.
          </FieldDescription>
          <FieldError errors={[errors.keywords]} />
        </Field>
        <Field data-invalid={!!errors.audience}>
          <FieldLabel htmlFor="niche-audience">Public visé</FieldLabel>
          <Input id="niche-audience" {...form.register("audience")} />
          <FieldError errors={[errors.audience]} />
        </Field>
        <Field data-invalid={!!errors.angle}>
          <FieldLabel htmlFor="niche-angle">Angle</FieldLabel>
          <Input id="niche-angle" {...form.register("angle")} />
          <FieldError errors={[errors.angle]} />
        </Field>
        <Field data-invalid={!!errors.promise}>
          <FieldLabel htmlFor="niche-promise">Promesse</FieldLabel>
          <Input id="niche-promise" {...form.register("promise")} />
          <FieldError errors={[errors.promise]} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field data-invalid={!!errors.price_min}>
            <FieldLabel htmlFor="niche-price-min">Prix minimum (FCFA)</FieldLabel>
            <Input id="niche-price-min" inputMode="numeric" {...form.register("price_min")} />
            <FieldError errors={[errors.price_min]} />
          </Field>
          <Field data-invalid={!!errors.price_max}>
            <FieldLabel htmlFor="niche-price-max">Prix maximum (FCFA)</FieldLabel>
            <Input id="niche-price-max" inputMode="numeric" {...form.register("price_max")} />
            <FieldError errors={[errors.price_max]} />
          </Field>
        </div>
      </FieldGroup>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer la niche"}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>Annuler</Button>
      </div>
    </form>
  );
}

type NicheStatus = "proposed" | "published" | "dismissed" | "former";

function statusOf(niche: AdminNiche): NicheStatus {
  if (!niche.marketGroup) return "former";
  if (niche.dismissedAt) return "dismissed";
  return niche.published ? "published" : "proposed";
}

const STATUS_OPTIONS: { value: NicheStatus; label: string }[] = [
  { value: "proposed", label: "À valider" },
  { value: "published", label: "Publiées" },
  { value: "dismissed", label: "Écartées" },
  { value: "former", label: "Ancien catalogue" },
];

function NicheItem({ niche, onEdit }: { niche: AdminNiche; onEdit(): void }) {
  const setStatus = useSetNicheStatus();
  const remove = useDeleteNiche();
  const status = statusOf(niche);
  const w = niche.watch;
  const change = (next: "published" | "proposed" | "dismissed", done: string) =>
    setStatus.mutate({ id: niche.id, status: next }, {
      onSuccess: () => toast.success(done),
      onError: () => toast.error("La niche n'a pas pu être mise à jour."),
    });
  const facts = [
    niche.marketGroup ? MARKET_GROUPS[niche.marketGroup] : marketName(niche.market),
    w ? `${formatInteger(w.ads)} publicités, ${formatInteger(w.advertisers)} annonceurs` : null,
    w ? `${formatInteger(w.durableAds)} qui durent, ${formatInteger(w.newAds)} nouvelles en 30 j` : null,
    formatFcfaRange(w?.priceMin ?? niche.priceMin, w?.priceMax ?? niche.priceMax),
    `Recherches : ${niche.keywords.join(", ")} (${marketName(niche.market)})`,
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium">{niche.name}</p>
          <p className="text-xs text-muted-foreground">{facts.join(" · ")}</p>
        </div>
        <ScoreBadge niche={niche} className="shrink-0" />
      </div>
      <ScoreReasons niche={niche} />
      <div className="flex flex-wrap gap-2">
        {status === "proposed" && (
          <>
            <Button type="button" size="sm" disabled={setStatus.isPending} onClick={() => change("published", "Niche publiée.")}>
              <Check /> Publier
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={setStatus.isPending} onClick={() => change("dismissed", "Niche écartée : elle ne sera plus proposée.")}>
              <X /> Écarter
            </Button>
          </>
        )}
        {status === "published" && (
          <Button type="button" variant="outline" size="sm" disabled={setStatus.isPending} onClick={() => change("proposed", "Niche retirée : elle revient dans les niches à valider.")}>
            Retirer
          </Button>
        )}
        {status === "dismissed" && (
          <Button type="button" variant="outline" size="sm" disabled={setStatus.isPending} onClick={() => change("proposed", "Niche remise dans les niches à valider.")}>
            Remettre à valider
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}><Pencil /> Modifier</Button>
        {status === "former" && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={remove.isPending}><Trash2 /> Supprimer</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Supprimer « {niche.name} » ?</AlertDialogTitle>
                <AlertDialogDescription>
                  La niche disparaît. Les projets créés depuis elle sont conservés.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    remove.mutate(niche.id, {
                      onSuccess: () => toast.success("Niche supprimée."),
                      onError: () => toast.error("La niche n'a pas pu être supprimée."),
                    })}
                >
                  Supprimer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </li>
  );
}

/** Niches found by the watch: proposed ones to validate, published ones, turned down ones. */
export function NichesPanel() {
  const niches = useAdminNiches();
  const [status, setStatus] = useState<NicheStatus>("proposed");
  // null: list only; an id: editing that niche.
  const [editing, setEditing] = useState<string | null>(null);
  const current = niches.data?.find((n) => n.id === editing);

  if (niches.isPending) return <Skeleton className="h-64 w-full" />;
  if (niches.isError) return <p className="text-sm text-destructive">Les niches n'ont pas pu être chargées.</p>;

  if (current) {
    return (
      <section className="flex flex-col gap-4 rounded-card border bg-card shadow-card p-3">
        <h3 className="font-medium">Modifier « {current.name} »</h3>
        <NicheForm key={current.id} niche={current} onDone={() => setEditing(null)} />
      </section>
    );
  }

  const counts = new Map<NicheStatus, number>();
  for (const niche of niches.data) counts.set(statusOf(niche), (counts.get(statusOf(niche)) ?? 0) + 1);
  // The most measured first: those are the ones worth deciding on.
  const shown = niches.data
    .filter((n) => statusOf(n) === status)
    .sort((a, b) => (b.watch?.ads ?? 0) - (a.watch?.ads ?? 0) || (b.score ?? -1) - (a.score ?? -1));
  const options = STATUS_OPTIONS
    .filter((o) => o.value !== "former" || counts.has("former"))
    .map((o) => ({ value: o.value, label: `${o.label} (${formatInteger(counts.get(o.value) ?? 0)})` }));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Les niches viennent des publicités de la veille : chaque niche trouvée est proposée ici. Publiée, elle apparaît aux
        créateurs ; écartée, elle n'est plus proposée.
      </p>
      <FilterPills<NicheStatus> label="Statut" value={status} options={options} onChange={(v) => v && setStatus(v)} />
      {shown.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {status === "proposed" ? "Aucune niche à valider pour le moment." : "Aucune niche ici."}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((niche) => <NicheItem key={niche.id} niche={niche} onEdit={() => setEditing(niche.id)} />)}
      </ul>
    </div>
  );
}
