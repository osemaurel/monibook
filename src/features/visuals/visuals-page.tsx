import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Pencil, X } from "lucide-react";
import { type ChangeEvent, type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PageIntro } from "@/components/creation-kit";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { CreditCost } from "@/features/credits/credit-cost";
import { useCreditCheck } from "@/features/credits/use-credits";
import { useCreateJob } from "@/features/jobs/use-jobs";
import { ACCEPTED_COVER_TYPES, MAX_COVER_INPUT_BYTES } from "@/features/projects/cover";
import { benefitsError, benefitsToText, parseBenefits } from "@/features/projects/offer";
import type { Project } from "@/features/projects/project";
import { useCurrentProject } from "@/features/projects/project-context";
import { type ProjectFields, useUpdateProjectFields } from "@/features/projects/use-projects";
import { formatCredits, formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { uploadVisualReference, useEbookTitle, useVisualBatches, type VisualBatchInput } from "./api";
import {
  BENEFITS_ON_VISUAL,
  HEADLINE_MAX_LENGTH,
  PROMISE_MAX_LENGTH,
  VARIATIONS_PER_BATCH,
  VISUAL_FORMATS,
  VISUAL_STYLES,
  type VisualFormat,
  VISUALS_JOB_KIND,
  type VisualStyle,
} from "./config";
import { VisualBatchCard } from "./visual-batch";

const digitsOnly = (value: string) => value.replace(/[\s  ]/g, "");

const FormSchema = z.object({
  format: z.enum(["square", "vertical"]),
  style: z.enum(["clean", "bold", "elegant", "warm", "modern"]),
  headline: z
    .string()
    .trim()
    .min(1, "Indiquez le titre affiché sur le visuel.")
    .max(HEADLINE_MAX_LENGTH, `${HEADLINE_MAX_LENGTH} caractères maximum.`),
  promise: z.string().trim().max(PROMISE_MAX_LENGTH, `${PROMISE_MAX_LENGTH} caractères maximum.`),
  price: z
    .string()
    .trim()
    .refine((v) => /^\d*$/.test(digitsOnly(v)), "Indiquez un montant entier en FCFA, sans décimale.")
    .refine((v) => Number(digitsOnly(v) || 0) <= 100_000_000, "Ce montant est trop élevé."),
  benefits: z.string().superRefine((value, ctx) => {
    const error = benefitsError(value);
    if (error) ctx.addIssue({ code: "custom", message: error });
  }),
  call_to_action: z
    .string()
    .trim()
    .min(1, "Indiquez le texte du bouton, par exemple « Je commande ».")
    .max(80, "80 caractères maximum."),
  guarantee: z.string().trim().max(200, "200 caractères maximum."),
});
type FormValues = z.infer<typeof FormSchema>;

function defaults(project: Project, ebookTitle: string | null): FormValues {
  return {
    format: "square",
    style: "bold",
    headline: (ebookTitle ?? project.name).slice(0, HEADLINE_MAX_LENGTH),
    promise: project.promise ?? "",
    price: project.planned_price_fcfa?.toString() ?? "",
    benefits: benefitsToText(project.benefits),
    call_to_action: project.call_to_action ?? "",
    guarantee: project.guarantee ?? "",
  };
}

/** What the project lacks and the form provides: saved so that it is never asked again. */
function missingProjectFields(project: Project, values: FormValues): Partial<ProjectFields> {
  const patch: Partial<ProjectFields> = {};
  const price = digitsOnly(values.price);
  const benefits = parseBenefits(values.benefits);
  if (!project.promise && values.promise) patch.promise = values.promise;
  if (project.planned_price_fcfa === null && price) patch.planned_price_fcfa = Number(price);
  if (project.benefits.length === 0 && benefits.length > 0) patch.benefits = benefits;
  if (!project.call_to_action && values.call_to_action) patch.call_to_action = values.call_to_action;
  if (!project.guarantee && values.guarantee) patch.guarantee = values.guarantee;
  return patch;
}

function toInput(values: FormValues, referencePath: string | undefined): VisualBatchInput {
  const price = digitsOnly(values.price);
  return {
    format: values.format,
    style: values.style,
    headline: values.headline,
    ...(values.promise ? { promise: values.promise } : {}),
    ...(price ? { price_fcfa: Number(price) } : {}),
    benefits: parseBenefits(values.benefits),
    call_to_action: values.call_to_action,
    ...(values.guarantee ? { guarantee: values.guarantee } : {}),
    ...(referencePath ? { reference_path: referencePath } : {}),
  };
}

function VisualsForm({ project, ebookTitle, onLaunched }: {
  project: Project;
  ebookTitle: string | null;
  onLaunched(): void;
}) {
  const userId = useUserId();
  const check = useCreditCheck(VISUALS_JOB_KIND);
  const createJob = useCreateJob();
  const updateProject = useUpdateProjectFields();
  const form = useForm<FormValues>({ resolver: zodResolver(FormSchema), defaultValues: defaults(project, ebookTitle) });
  const { errors } = form.formState;
  const [reference, setReference] = useState<File | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [pending, setPending] = useState(false);
  const [editingTexts, setEditingTexts] = useState(() => {
    const initial = form.getValues();
    return !initial.headline.trim() || !initial.call_to_action.trim();
  });

  useEffect(() => {
    if (!reference) return setPreviewUrl(undefined);
    const url = URL.createObjectURL(reference);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [reference]);

  function pickReference(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_COVER_TYPES.split(",").includes(file.type)) {
      return setReferenceError("Choisissez une image JPEG, PNG ou WebP.");
    }
    if (file.size > MAX_COVER_INPUT_BYTES) return setReferenceError("Cette image dépasse 15 Mo.");
    setReferenceError(null);
    setReference(file);
  }

  const submit = form.handleSubmit(async (values) => {
    setPending(true);
    try {
      let referencePath: string | undefined;
      if (reference) {
        try {
          referencePath = await uploadVisualReference(userId, project.id, reference);
        } catch {
          toast.error("L'image de référence n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.");
          return;
        }
      }
      const patch = missingProjectFields(project, values);
      if (Object.keys(patch).length > 0) {
        await updateProject.mutateAsync({ projectId: project.id, patch }).catch(() =>
          toast.warning("Les informations ajoutées n'ont pas pu être enregistrées dans le projet.")
        );
      }
      await createJob.mutateAsync({ kind: VISUALS_JOB_KIND, projectId: project.id, input: { ...toInput(values, referencePath) } });
      toast.success("Lot lancé. Vous pouvez fermer cette page : vos visuels seront enregistrés.");
      setReference(null);
      setEditingTexts(false);
      onLaunched();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  }, () => setEditingTexts(true)); // a text the visual needs is missing: show it next to its message

  const values = form.watch();
  const format = values.format;
  const style = values.style;
  const price = digitsOnly(values.price ?? "");
  const benefits = parseBenefits(values.benefits ?? "");

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-6 rounded-card border bg-card p-4 shadow-card sm:p-5"
    >
      <ChoiceRow label="Format" hint={VISUAL_FORMATS[format].use}>
        {(Object.keys(VISUAL_FORMATS) as VisualFormat[]).map((value) => (
          <ChoicePill
            key={value}
            name="visual-format"
            value={value}
            checked={format === value}
            onChange={() => form.setValue("format", value)}
          >
            <span
              className={cn("rounded-[3px] border-[1.5px] border-current text-muted-foreground", value === "square" ? "size-3.5" : "h-4 w-2.5")}
              aria-hidden
            />
            {VISUAL_FORMATS[value].label} <span className="text-muted-foreground">{VISUAL_FORMATS[value].ratio}</span>
          </ChoicePill>
        ))}
      </ChoiceRow>

      <ChoiceRow label="Style" hint={VISUAL_STYLES[style].description}>
        {(Object.keys(VISUAL_STYLES) as VisualStyle[]).map((value) => (
          <ChoicePill
            key={value}
            name="visual-style"
            value={value}
            checked={style === value}
            onChange={() => form.setValue("style", value)}
          >
            <span className="flex -space-x-1" aria-hidden>
              {VISUAL_STYLES[value].swatch.map((color) => (
                <span key={color} className="size-3 rounded-full ring-1 ring-black/15" style={{ backgroundColor: color }} />
              ))}
            </span>
            {VISUAL_STYLES[value].label}
          </ChoicePill>
        ))}
      </ChoiceRow>

      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-body font-semibold">Textes du visuel</h3>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            aria-expanded={editingTexts}
            onClick={() => setEditingTexts((open) => !open)}
          >
            {editingTexts ? "Masquer" : <><Pencil data-icon="inline-start" /> Modifier</>}
          </Button>
        </div>

        {!editingTexts && (
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-body">
            <SummaryLine label="Titre">{values.headline}</SummaryLine>
            {values.promise && <SummaryLine label="Promesse">{values.promise}</SummaryLine>}
            {/^\d+$/.test(price) && <SummaryLine label="Prix">{formatFcfa(Number(price))}</SummaryLine>}
            {benefits.length > 0 && (
              <SummaryLine label="Bénéfices">{benefits.slice(0, BENEFITS_ON_VISUAL).join(" · ")}</SummaryLine>
            )}
            <SummaryLine label="Bouton">{values.call_to_action}</SummaryLine>
            {values.guarantee && <SummaryLine label="Garantie">{values.guarantee}</SummaryLine>}
          </dl>
        )}

        {editingTexts && (
          // Two columns sized to what they hold: the messages on the left, the offer on the right.
          <div className="grid max-w-4xl grid-cols-1 gap-x-6 gap-y-4 pt-1 md:grid-cols-2">
            <FieldGroup className="gap-4">
              <Field data-invalid={!!errors.headline}>
                <FieldLabel htmlFor="headline">Titre affiché</FieldLabel>
                <Input id="headline" aria-invalid={!!errors.headline} {...form.register("headline")} />
                <FieldError errors={[errors.headline]} />
              </Field>
              <Field data-invalid={!!errors.promise}>
                <FieldLabel htmlFor="promise">Promesse</FieldLabel>
                <Textarea id="promise" rows={2} {...form.register("promise")} />
                <FieldError errors={[errors.promise]} />
              </Field>
              <Field data-invalid={!!errors.benefits}>
                <FieldLabel htmlFor="benefits">Bénéfices</FieldLabel>
                <Textarea id="benefits" rows={3} placeholder="Un bénéfice par ligne" {...form.register("benefits")} />
                <FieldDescription>Un par ligne, les {BENEFITS_ON_VISUAL} premiers sont affichés.</FieldDescription>
                <FieldError errors={[errors.benefits]} />
              </Field>
            </FieldGroup>
            <FieldGroup className="gap-4">
              <Field data-invalid={!!errors.price}>
                <FieldLabel htmlFor="price">Prix (FCFA)</FieldLabel>
                <Input id="price" inputMode="numeric" placeholder="Ex. : 5000" className="md:w-64" {...form.register("price")} />
                {!errors.price && /^\d+$/.test(price) && <FieldDescription>Affiché : {formatFcfa(Number(price))}</FieldDescription>}
                <FieldError errors={[errors.price]} />
              </Field>
              <Field data-invalid={!!errors.call_to_action}>
                <FieldLabel htmlFor="call_to_action">Texte du bouton</FieldLabel>
                <Input
                  id="call_to_action"
                  placeholder="Ex. : Je commande"
                  className="md:w-64"
                  aria-invalid={!!errors.call_to_action}
                  {...form.register("call_to_action")}
                />
                <FieldError errors={[errors.call_to_action]} />
              </Field>
              <Field data-invalid={!!errors.guarantee}>
                <FieldLabel htmlFor="guarantee">Garantie</FieldLabel>
                <GrowingInput
                  id="guarantee"
                  value={values.guarantee ?? ""}
                  placeholder="Ex. : Remboursé sous 7 jours"
                  {...form.register("guarantee")}
                />
                <FieldError errors={[errors.guarantee]} />
              </Field>
            </FieldGroup>
          </div>
        )}
      </section>

      <div className="flex flex-col gap-1">
        {reference
          ? (
            <div className="flex items-center gap-3">
              <img src={previewUrl} alt="Image de référence choisie" className="size-10 shrink-0 rounded-md border object-cover" />
              <span className="min-w-0 flex-1 truncate text-body">{reference.name}</span>
              <Button type="button" variant="ghost" size="sm" asChild>
                <label htmlFor="reference-input" className="cursor-pointer">Changer</label>
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Retirer l'image de référence" onClick={() => setReference(null)}>
                <X />
              </Button>
            </div>
          )
          : (
            <Button type="button" variant="ghost" size="sm" className="-ml-2 self-start" asChild>
              <label htmlFor="reference-input" className="cursor-pointer">
                <ImagePlus data-icon="inline-start" />
                Ajouter une image de référence <span className="font-normal text-muted-foreground">(facultatif)</span>
              </label>
            </Button>
          )}
        <input id="reference-input" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pickReference} />
        {referenceError && <p className="text-caption text-destructive">{referenceError}</p>}
      </div>

      <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <CreditCost check={check} className="w-auto border-0 bg-transparent p-0" />
        <Button type="submit" className="w-full sm:w-auto" disabled={pending || !check.affordable}>
          {pending
            ? "Lancement…"
            : `Générer ${VARIATIONS_PER_BATCH} visuels${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
        </Button>
      </div>
    </form>
  );
}

/** A choice among a few options, laid out as pills on one row, with what the chosen one means. */
function ChoiceRow({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground"> · {hint}</span>
      </p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function ChoicePill({ name, value, checked, onChange, children }: {
  name: string;
  value: string;
  checked: boolean;
  onChange(): void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-control-lg cursor-pointer items-center gap-2 rounded-full border bg-card px-3.5 text-body font-medium transition-[border-color,box-shadow] hover:border-foreground/35",
        "has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}

/**
 * A field as wide as what it holds: on a computer it starts at the width of the fields above it and
 * widens while one types, up to the column. On a phone it takes the whole line, like the others.
 */
function GrowingInput({ value, ...props }: ComponentProps<typeof Input> & { value: string }) {
  return (
    <div className="grid w-full md:inline-grid md:w-auto md:max-w-full md:min-w-64 md:self-start">
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 h-0 min-w-0 overflow-hidden border px-3 pr-5 text-base whitespace-pre md:text-body"
      >
        {value}
      </span>
      <Input className="col-start-1 row-start-1" {...props} />
    </div>
  );
}

function SummaryLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate">{children}</dd>
    </>
  );
}

export function VisualsPage() {
  const project = useCurrentProject();
  const ebookTitle = useEbookTitle(project.id);
  const batches = useVisualBatches(project.id);
  const listRef = useRef<HTMLElement>(null);
  const count = batches.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <PageIntro
          title="Visuels publicitaires"
          description={`${VARIATIONS_PER_BATCH} visuels par lot : produit en vedette, bénéfices, promesse et offre.`}
        />
        {ebookTitle.isPending
          ? <Skeleton className="h-80 w-full rounded-card" />
          : (
            <VisualsForm
              project={project}
              ebookTitle={ebookTitle.data ?? null}
              onLaunched={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            />
          )}
      </div>

      <section ref={listRef} className="flex scroll-mt-4 flex-col gap-4">
        {count > 0 && (
          <h2 className="text-lead font-semibold">
            Vos visuels <span className="font-normal text-muted-foreground tabular-nums">· {count} {count > 1 ? "lots" : "lot"}</span>
          </h2>
        )}
        {batches.isPending && <Skeleton className="h-48 w-full rounded-card" />}
        {batches.data?.map((batch) => <VisualBatchCard key={batch.job.id} batch={batch} />)}
        {batches.isError && (
          <p className="text-body text-destructive">Vos visuels n'ont pas pu être chargés. Vérifiez votre connexion.</p>
        )}
      </section>
    </div>
  );
}
