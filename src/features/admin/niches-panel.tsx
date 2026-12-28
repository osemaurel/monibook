import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { MARKET_CODES, marketName } from "@/features/market/markets";
import type { Niche } from "@/features/niches/api";
import { ScoreBadge, ScoreReasons } from "@/features/niches/score";
import { LANGUAGE_LABELS } from "@/features/projects/project";
import { formatFcfaRange } from "@/lib/format";
import { useAdminNiches, useDeleteNiche, useSaveNiche } from "./api";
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
            ? "Niche enregistrée. Ses mots-clés ont changé : elle sera mesurée de nouveau à la prochaine collecte."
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
            <FieldLabel htmlFor="niche-market">Marché visé</FieldLabel>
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
            <FieldDescription>Publicités et tendances sont mesurées dans ce pays.</FieldDescription>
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
          <FieldLabel htmlFor="niche-keywords">Mots-clés</FieldLabel>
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
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4" {...form.register("published")} />
          Publiée : visible par les créateurs
        </label>
      </FieldGroup>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer la niche"}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>Annuler</Button>
      </div>
    </form>
  );
}

function NicheItem({ niche, onEdit }: { niche: Niche; onEdit(): void }) {
  const remove = useDeleteNiche();
  const price = formatFcfaRange(niche.priceMin, niche.priceMax);
  return (
    <li className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{niche.name}</p>
            <Badge variant={niche.published ? "default" : "outline"}>{niche.published ? "Publiée" : "Brouillon"}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {marketName(niche.market)} · {niche.keywords.join(", ")}
            {price && ` · ${price}`}
          </p>
        </div>
        <ScoreBadge niche={niche} className="shrink-0" />
      </div>
      <ScoreReasons niche={niche} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onEdit}><Pencil /> Modifier</Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" size="sm" disabled={remove.isPending}><Trash2 /> Supprimer</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer « {niche.name} » ?</AlertDialogTitle>
              <AlertDialogDescription>
                La niche disparaît du catalogue. Les projets créés depuis elle sont conservés, et ses mots-clés restent
                suivis dans la veille.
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
      </div>
    </li>
  );
}

/** The curated catalogue: drafts and published niches, each with its score and reasons. */
export function NichesPanel() {
  const niches = useAdminNiches();
  // null: list only; "new": creating; an id: editing that niche.
  const [editing, setEditing] = useState<string | null>(null);
  const current = niches.data?.find((n) => n.id === editing);

  if (niches.isPending) return <Skeleton className="h-64 w-full" />;
  if (niches.isError) return <p className="text-sm text-destructive">Le catalogue n'a pas pu être chargé.</p>;

  if (editing) {
    return (
      <section className="flex flex-col gap-4 rounded-card border bg-card shadow-card p-3">
        <h3 className="font-medium">{current ? `Modifier « ${current.name} »` : "Nouvelle niche"}</h3>
        <NicheForm key={editing} niche={current} onDone={() => setEditing(null)} />
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Button type="button" onClick={() => setEditing("new")}><Plus /> Nouvelle niche</Button>
      {niches.data.length === 0 && <p className="text-sm text-muted-foreground">Le catalogue est vide.</p>}
      <ul className="flex flex-col gap-3">
        {niches.data.map((niche) => <NicheItem key={niche.id} niche={niche} onEdit={() => setEditing(niche.id)} />)}
      </ul>
    </div>
  );
}
