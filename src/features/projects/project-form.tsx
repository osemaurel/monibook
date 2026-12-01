import { FolderOpen, Gift, ImageIcon } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ChangeEvent, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Panel, StickyActions } from "@/components/creation-kit";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatFcfa } from "@/lib/format";
import { ACCEPTED_COVER_TYPES, MAX_COVER_INPUT_BYTES } from "./cover";
import {
  benefitsError,
  benefitsToText,
  CALL_TO_ACTION_MAX_LENGTH,
  GUARANTEE_MAX_LENGTH,
  MAX_BENEFITS,
  parseBenefits,
} from "./offer";
import { LANGUAGE_LABELS, PROJECT_STATUS_LABELS, type Project, type ProjectLanguage, type ProjectStatus } from "./project";
import { ProjectCover } from "./project-cover";
import { type CoverChange, type ProjectFields, type SaveProjectResult, useSaveProject } from "./use-projects";

const MAX_PRICE_FCFA = 100_000_000;
const digitsOnly = (value: string) => value.replace(/[\s  ]/g, "");
const optionalText = (max: number) => z.string().trim().max(max, `${max} caractères maximum.`);

const FormSchema = z.object({
  name: z.string().trim().min(1, "Donnez un nom à votre projet.").max(120, "120 caractères maximum."),
  niche: optionalText(200),
  angle: optionalText(500),
  audience: optionalText(500),
  promise: optionalText(300),
  price: z
    .string()
    .trim()
    .refine((v) => /^\d*$/.test(digitsOnly(v)), "Indiquez un montant entier en FCFA, sans décimale.")
    .refine((v) => Number(digitsOnly(v) || 0) <= MAX_PRICE_FCFA, "Ce montant est trop élevé."),
  benefits: z.string().superRefine((value, ctx) => {
    const error = benefitsError(value);
    if (error) ctx.addIssue({ code: "custom", message: error });
  }),
  call_to_action: optionalText(CALL_TO_ACTION_MAX_LENGTH),
  guarantee: optionalText(GUARANTEE_MAX_LENGTH),
  language: z.enum(["fr", "en"]),
  status: z.enum(["draft", "in_progress", "launched", "archived"]),
});
type FormValues = z.infer<typeof FormSchema>;

function toFields(values: FormValues): ProjectFields {
  const orNull = (value: string) => (value.trim() === "" ? null : value.trim());
  const price = digitsOnly(values.price);
  return {
    name: values.name.trim(),
    niche: orNull(values.niche),
    angle: orNull(values.angle),
    audience: orNull(values.audience),
    promise: orNull(values.promise),
    planned_price_fcfa: price === "" ? null : Number(price),
    benefits: parseBenefits(values.benefits),
    call_to_action: orNull(values.call_to_action),
    guarantee: orNull(values.guarantee),
    language: values.language as ProjectLanguage,
    status: values.status as ProjectStatus,
  };
}

function defaults(project?: Project): FormValues {
  return {
    name: project?.name ?? "",
    niche: project?.niche ?? "",
    angle: project?.angle ?? "",
    audience: project?.audience ?? "",
    promise: project?.promise ?? "",
    price: project?.planned_price_fcfa?.toString() ?? "",
    benefits: benefitsToText(project?.benefits ?? []),
    call_to_action: project?.call_to_action ?? "",
    guarantee: project?.guarantee ?? "",
    language: project?.language ?? "fr",
    status: project?.status ?? "draft",
  };
}

export function ProjectForm({ project, submitLabel, onSaved }: {
  project?: Project;
  submitLabel: string;
  onSaved(result: SaveProjectResult): void;
}) {
  const save = useSaveProject();
  const form = useForm<FormValues>({ resolver: zodResolver(FormSchema), defaultValues: defaults(project) });
  const { errors } = form.formState;

  const [cover, setCover] = useState<CoverChange>({ type: "keep" });
  const [coverError, setCoverError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();

  useEffect(() => {
    if (cover.type !== "replace") return setPreviewUrl(undefined);
    const url = URL.createObjectURL(cover.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  function pickCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_COVER_TYPES.split(",").includes(file.type)) {
      return setCoverError("Choisissez une image JPEG, PNG ou WebP.");
    }
    if (file.size > MAX_COVER_INPUT_BYTES) return setCoverError("Cette image dépasse 15 Mo.");
    setCoverError(null);
    setCover({ type: "replace", file });
  }

  const submit = form.handleSubmit((values) =>
    save.mutate({ project, fields: toFields(values), cover }, { onSuccess: onSaved })
  );

  const price = digitsOnly(form.watch("price") ?? "");
  const hasCover = cover.type === "replace" || (cover.type === "keep" && !!project?.cover_path);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Panel icon={FolderOpen} title="Le produit">
        <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Nom du projet</FieldLabel>
            <Input id="name" autoComplete="off" aria-invalid={!!errors.name} {...form.register("name")} />
            <FieldError errors={[errors.name]} />
          </Field>

          <Field data-invalid={!!errors.niche}>
            <FieldLabel htmlFor="niche">Niche</FieldLabel>
            <Input id="niche" placeholder="Ex. : cuisine rapide pour étudiants" {...form.register("niche")} />
            <FieldError errors={[errors.niche]} />
          </Field>

          <Field data-invalid={!!errors.angle} className="sm:col-span-2">
            <FieldLabel htmlFor="angle">Angle</FieldLabel>
            <Textarea id="angle" rows={2} placeholder="Ce qui rend votre produit différent" {...form.register("angle")} />
            <FieldError errors={[errors.angle]} />
          </Field>

          <Field data-invalid={!!errors.audience} className="sm:col-span-2">
            <FieldLabel htmlFor="audience">Audience</FieldLabel>
            <Textarea id="audience" rows={2} placeholder="À qui s'adresse ce produit" {...form.register("audience")} />
            <FieldError errors={[errors.audience]} />
          </Field>

          <Field data-invalid={!!errors.promise} className="sm:col-span-2">
            <FieldLabel htmlFor="promise">Promesse</FieldLabel>
            <Textarea id="promise" rows={2} placeholder="Le résultat que l'acheteur obtiendra" {...form.register("promise")} />
            <FieldError errors={[errors.promise]} />
          </Field>

          <Field data-invalid={!!errors.price}>
            <FieldLabel htmlFor="price">Prix envisagé (FCFA)</FieldLabel>
            <Input id="price" inputMode="numeric" placeholder="Ex. : 5000" {...form.register("price")} />
            {!errors.price && /^\d+$/.test(price) && <FieldDescription>Soit {formatFcfa(Number(price))}</FieldDescription>}
            <FieldError errors={[errors.price]} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="language">Langue</FieldLabel>
              <Controller
                control={form.control}
                name="language"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="language" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="status">Statut</FieldLabel>
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="status" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
        </FieldGroup>
      </Panel>

      <Panel icon={Gift} title="L'offre" aside={<span className="text-caption text-muted-foreground">Reprise par les visuels et les textes de vente</span>}>
        <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.benefits} className="sm:col-span-2">
            <FieldLabel htmlFor="benefits">Bénéfices</FieldLabel>
            <Textarea
              id="benefits"
              rows={4}
              placeholder={"Un bénéfice par ligne, par exemple :\nDes repas prêts en 15 minutes\nMoins de 2 000 FCFA par jour"}
              aria-invalid={!!errors.benefits}
              {...form.register("benefits")}
            />
            <FieldDescription>Un par ligne, {MAX_BENEFITS} au maximum.</FieldDescription>
            <FieldError errors={[errors.benefits]} />
          </Field>

          <Field data-invalid={!!errors.call_to_action}>
            <FieldLabel htmlFor="call_to_action">Appel à l'action</FieldLabel>
            <Input id="call_to_action" placeholder="Ex. : Je commande maintenant" {...form.register("call_to_action")} />
            <FieldError errors={[errors.call_to_action]} />
          </Field>

          <Field data-invalid={!!errors.guarantee}>
            <FieldLabel htmlFor="guarantee">Garantie</FieldLabel>
            <Input id="guarantee" placeholder="Ex. : Satisfait ou remboursé pendant 7 jours" {...form.register("guarantee")} />
            <FieldError errors={[errors.guarantee]} />
          </Field>
        </FieldGroup>
      </Panel>

      <Panel icon={ImageIcon} title="Couverture">
        <div className="flex items-center gap-4 rounded-lg border border-dashed p-3">
          <span className="rounded-lg bg-muted/60 p-2">
            <ProjectCover
              path={cover.type === "remove" ? null : project?.cover_path ?? null}
              previewUrl={previewUrl}
              className="w-16 shrink-0 shadow-raised"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-caption text-muted-foreground">JPEG, PNG ou WebP. L'image est compressée avant l'envoi.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" asChild>
                <label htmlFor="cover-input" className="cursor-pointer">
                  {hasCover ? "Changer l'image" : "Choisir une image"}
                </label>
              </Button>
              {hasCover && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setCover({ type: "remove" })}>
                  Retirer
                </Button>
              )}
            </div>
          </div>
          <input id="cover-input" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pickCover} />
        </div>
        {coverError && <p className="text-caption text-destructive">{coverError}</p>}
      </Panel>

      {save.isError && (
        <p className="text-body text-destructive">Le projet n'a pas pu être enregistré. Vérifiez votre connexion et réessayez.</p>
      )}

      <StickyActions>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Enregistrement…" : submitLabel}
        </Button>
      </StickyActions>
    </form>
  );
}
