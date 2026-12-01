import { zodResolver } from "@hookform/resolvers/zod";
import { Frame, ImagePlus, Images, Palette, Plus, Sparkles, TextCursorInput, X } from "lucide-react";
import { type ChangeEvent, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { OptionCard, PageIntro, Panel, StickyActions } from "@/components/creation-kit";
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
      onLaunched();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  });

  const format = form.watch("format");
  const style = form.watch("style");
  const price = digitsOnly(form.watch("price") ?? "");

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Panel icon={Frame} title="Format">
        <div role="radiogroup" aria-label="Format" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(VISUAL_FORMATS) as VisualFormat[]).map((value) => (
            <OptionCard
              key={value}
              name="visual-format"
              value={value}
              checked={format === value}
              onChange={() => form.setValue("format", value)}
              leading={
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted" aria-hidden>
                  <span className={cn("rounded-[3px] border-2 border-current text-muted-foreground", value === "square" ? "size-5" : "h-6 w-3.5")} />
                </span>
              }
              title={`${VISUAL_FORMATS[value].label} · ${VISUAL_FORMATS[value].ratio}`}
              description={VISUAL_FORMATS[value].use}
            />
          ))}
        </div>
      </Panel>

      <Panel icon={Palette} title="Style">
        <div role="radiogroup" aria-label="Style" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(VISUAL_STYLES) as VisualStyle[]).map((value) => (
            <OptionCard
              key={value}
              name="visual-style"
              value={value}
              checked={style === value}
              onChange={() => form.setValue("style", value)}
              leading={
                <span className="grid size-9 shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-muted p-1.5" aria-hidden>
                  {VISUAL_STYLES[value].swatch.slice(0, 4).map((color) => (
                    <span key={color} className="rounded-full ring-1 ring-black/10" style={{ backgroundColor: color }} />
                  ))}
                </span>
              }
              title={VISUAL_STYLES[value].label}
              description={VISUAL_STYLES[value].description}
            />
          ))}
        </div>
      </Panel>

      <Panel icon={TextCursorInput} title="Textes du visuel">
        <p className="-mt-1 text-caption text-muted-foreground">
          Pré-remplis depuis votre projet. Ce que vous ajoutez ici est aussi enregistré dans le projet ; les autres
          modifications ne valent que pour ce lot.
        </p>
        <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.headline} className="sm:col-span-2">
            <FieldLabel htmlFor="headline">Titre affiché</FieldLabel>
            <Input id="headline" aria-invalid={!!errors.headline} {...form.register("headline")} />
            <FieldError errors={[errors.headline]} />
          </Field>
          <Field data-invalid={!!errors.promise} className="sm:col-span-2">
            <FieldLabel htmlFor="promise">Promesse</FieldLabel>
            <Textarea id="promise" rows={2} {...form.register("promise")} />
            <FieldError errors={[errors.promise]} />
          </Field>
          <Field data-invalid={!!errors.price}>
            <FieldLabel htmlFor="price">Prix (FCFA)</FieldLabel>
            <Input id="price" inputMode="numeric" placeholder="Ex. : 5000" {...form.register("price")} />
            {!errors.price && /^\d+$/.test(price) && <FieldDescription>Affiché : {formatFcfa(Number(price))}</FieldDescription>}
            <FieldError errors={[errors.price]} />
          </Field>
          <Field data-invalid={!!errors.call_to_action}>
            <FieldLabel htmlFor="call_to_action">Appel à l'action</FieldLabel>
            <Input
              id="call_to_action"
              placeholder="Ex. : Je commande"
              aria-invalid={!!errors.call_to_action}
              {...form.register("call_to_action")}
            />
            <FieldError errors={[errors.call_to_action]} />
          </Field>
          <Field data-invalid={!!errors.benefits} className="sm:col-span-2">
            <FieldLabel htmlFor="benefits">Bénéfices</FieldLabel>
            <Textarea id="benefits" rows={3} placeholder="Un bénéfice par ligne" {...form.register("benefits")} />
            <FieldDescription>Un par ligne. Les {BENEFITS_ON_VISUAL} premiers apparaissent sur le visuel « Bénéfices ».</FieldDescription>
            <FieldError errors={[errors.benefits]} />
          </Field>
          <Field data-invalid={!!errors.guarantee} className="sm:col-span-2">
            <FieldLabel htmlFor="guarantee">Garantie</FieldLabel>
            <Input id="guarantee" placeholder="Ex. : Satisfait ou remboursé pendant 7 jours" {...form.register("guarantee")} />
            <FieldError errors={[errors.guarantee]} />
          </Field>
        </FieldGroup>
      </Panel>

      <Panel icon={ImagePlus} title="Référence visuelle (facultatif)">
        <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
          {previewUrl
            ? <img src={previewUrl} alt="Référence choisie" className="size-14 shrink-0 rounded-md border object-cover" />
            : (
              <span className="grid size-14 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <ImagePlus className="size-5" aria-hidden />
              </span>
            )}
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="text-body font-medium">{reference ? reference.name : "Un style qui vous plaît"}</p>
            <p className="text-caption text-muted-foreground">
              Des couleurs ou une ambiance à suivre. JPEG, PNG ou WebP, compressée avant l'envoi.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" asChild>
            <label htmlFor="reference-input" className="cursor-pointer">{reference ? "Changer" : "Ajouter"}</label>
          </Button>
          {reference && (
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Retirer la référence" onClick={() => setReference(null)}>
              <X />
            </Button>
          )}
          <input id="reference-input" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pickReference} />
        </div>
        {referenceError && <p className="text-caption text-destructive">{referenceError}</p>}
      </Panel>

      <StickyActions>
        <CreditCost check={check} className="w-auto flex-1 sm:flex-none" />
        <Button type="submit" disabled={pending || !check.affordable}>
          <Sparkles data-icon="inline-start" />
          {pending
            ? "Lancement…"
            : `Générer ${VARIATIONS_PER_BATCH} visuels${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
        </Button>
      </StickyActions>
    </form>
  );
}

export function VisualsPage() {
  const project = useCurrentProject();
  const ebookTitle = useEbookTitle(project.id);
  const batches = useVisualBatches(project.id);
  const [formOpen, setFormOpen] = useState<boolean | null>(null);
  const count = batches.data?.length ?? 0;
  const open = formOpen ?? count === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageIntro
        title="Visuels publicitaires"
        description={`Chaque lot donne ${VARIATIONS_PER_BATCH} visuels aux concepts différents : produit en vedette, bénéfices, promesse et offre.`}
        action={count > 0 && (
          open
            ? <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Fermer le formulaire</Button>
            : <Button type="button" onClick={() => setFormOpen(true)}><Plus data-icon="inline-start" /> Nouveau lot</Button>
        )}
      />

      {batches.isPending || ebookTitle.isPending
        ? <Skeleton className="h-64 w-full rounded-card" />
        : open && <VisualsForm project={project} ebookTitle={ebookTitle.data ?? null} onLaunched={() => setFormOpen(false)} />}

      {count > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-body text-muted-foreground">
            <Images className="size-4" aria-hidden /> Vos lots <span className="tabular-nums">{count}</span>
          </h2>
          {batches.data!.map((batch) => <VisualBatchCard key={batch.job.id} batch={batch} />)}
        </section>
      )}
      {batches.isError && (
        <p className="text-body text-destructive">Vos visuels n'ont pas pu être chargés. Vérifiez votre connexion.</p>
      )}
    </div>
  );
}
