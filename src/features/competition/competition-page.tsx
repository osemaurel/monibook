import { FileText, ImagePlus, Link2, Megaphone, ScanSearch, X } from "lucide-react";
import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { CreditCost } from "@/features/credits/credit-cost";
import { type CreditCheck, useCreditCheck } from "@/features/credits/use-credits";
import { JobProgress } from "@/features/jobs/job-progress";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { useCreateJob, useProjectJobs } from "@/features/jobs/use-jobs";
import { AdCard } from "@/features/market/ad-card";
import { isDemoSource, useCurrentAdSource } from "@/features/market/ads";
import { useNiche, useNicheAds } from "@/features/niches/api";
import { ACCEPTED_COVER_TYPES, MAX_COVER_INPUT_BYTES } from "@/features/projects/cover";
import type { Project } from "@/features/projects/project";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatCredits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AnalysisCard } from "./analysis-card";
import { uploadScreenshot, useAnalyses, useProjectNicheId } from "./api";
import { adRefFromInput, ANALYSIS_JOB_KIND, NOTE_MAX_LENGTH } from "./config";

type Mode = "link" | "upload";
const RECENT_FAILURE_MS = 24 * 3_600_000;

const launchLabel = (check: CreditCheck, label: string) =>
  `${label}${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`;

function AnalysisForm({ project }: { project: Project }) {
  const userId = useUserId();
  const check = useCreditCheck(ANALYSIS_JOB_KIND);
  const createJob = useCreateJob();
  const [mode, setMode] = useState<Mode>("link");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!file) return setPreviewUrl(undefined);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    if (!ACCEPTED_COVER_TYPES.split(",").includes(picked.type)) return setError("Choisissez une image JPEG, PNG ou WebP.");
    if (picked.size > MAX_COVER_INPUT_BYTES) return setError("Cette image dépasse 15 Mo.");
    setError(null);
    setFile(picked);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmedNote = note.trim();
    if (trimmedNote.length > NOTE_MAX_LENGTH) return setError(`La précision fait ${NOTE_MAX_LENGTH} caractères au maximum.`);
    if (mode === "link" && !adRefFromInput(url)) {
      return setError(
        "Ce lien ne contient pas de référence de publicité. Copiez le lien de la publicité depuis la bibliothèque publicitaire, ou déposez une capture.",
      );
    }
    if (mode === "upload" && !file) return setError("Choisissez la capture d'écran de la publicité.");
    setError(null);
    setPending(true);
    try {
      let input: Record<string, unknown>;
      if (mode === "link") input = { source: "link", url: url.trim() };
      else {
        try {
          input = { source: "upload", path: await uploadScreenshot(userId, project.id, file!) };
        } catch {
          toast.error("La capture n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.");
          return;
        }
      }
      if (trimmedNote) input.note = trimmedNote;
      await createJob.mutateAsync({ kind: ANALYSIS_JOB_KIND, projectId: project.id, input });
      toast.success("Analyse lancée. Vous pouvez fermer cette page : le rapport sera enregistré.");
      setUrl("");
      setFile(null);
      setNote("");
    } catch (launchError) {
      toast.error(launchError instanceof Error ? launchError.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  }

  const modes: { value: Mode; label: string; icon: typeof Link2 }[] = [
    { value: "link", label: "Coller un lien", icon: Link2 },
    { value: "upload", label: "Déposer une capture", icon: ImagePlus },
  ];

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Publicité à analyser" className="grid grid-cols-2 gap-2">
        {modes.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => {
              setMode(value);
              setError(null);
            }}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg border p-3 text-sm",
              mode === value && "border-foreground bg-muted/50 font-medium",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <FieldGroup>
        {mode === "link"
          ? (
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="ad-url">Lien de la publicité</FieldLabel>
              <Input
                id="ad-url"
                inputMode="url"
                placeholder="https://www.facebook.com/ads/library/?id=…"
                value={url}
                aria-invalid={!!error}
                onChange={(e) => setUrl(e.target.value)}
              />
              <FieldDescription>Le lien de la publicité dans la bibliothèque publicitaire, ou son numéro.</FieldDescription>
            </Field>
          )
          : (
            <Field data-invalid={!!error}>
              <FieldLabel>Capture d'écran de la publicité</FieldLabel>
              <div className="flex items-center gap-3">
                {previewUrl && <img src={previewUrl} alt="Capture choisie" className="size-16 rounded-md border object-cover" />}
                <Button type="button" variant="outline" asChild>
                  <label htmlFor="screenshot-input" className="cursor-pointer">
                    <ImagePlus /> {file ? "Changer l'image" : "Choisir une image"}
                  </label>
                </Button>
                {file && (
                  <Button type="button" variant="ghost" size="icon" aria-label="Retirer la capture" onClick={() => setFile(null)}>
                    <X />
                  </Button>
                )}
                <input id="screenshot-input" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pickFile} />
              </div>
              <FieldDescription>La publicité entière, texte compris. Compressée avant l'envoi.</FieldDescription>
            </Field>
          )}
        {error && <FieldError>{error}</FieldError>}
        <Field>
          <FieldLabel htmlFor="note">Précision (facultatif)</FieldLabel>
          <Textarea
            id="note"
            rows={2}
            value={note}
            placeholder="Ex. : ce concurrent vise surtout les étudiants"
            onChange={(e) => setNote(e.target.value)}
          />
          <FieldDescription>Votre projet est déjà pris en compte pour le positionnement.</FieldDescription>
        </Field>
      </FieldGroup>

      <div className="flex flex-col gap-2">
        <CreditCost check={check} />
        <Button type="submit" size="lg" disabled={pending || !check.affordable}>
          {pending ? "Lancement…" : launchLabel(check, "Analyser la publicité")}
        </Button>
      </div>
    </form>
  );
}

/** Long-running ads of the niche the project comes from, each one ready to analyse. */
function NicheAdsToAnalyse({ project, nicheId }: { project: Project; nicheId: string }) {
  const niche = useNiche(nicheId);
  const source = useCurrentAdSource();
  const ads = useNicheAds(niche.data, source.isPending ? undefined : source.data ?? null, 6);
  const check = useCreditCheck(ANALYSIS_JOB_KIND);
  const createJob = useCreateJob();
  const [launching, setLaunching] = useState<string | null>(null);

  if (niche.isPending || source.isPending || ads.isPending) return <Skeleton className="h-24 w-full" />;
  if (!niche.data || !ads.data || ads.data.length === 0) return null;

  async function analyse(adId: string) {
    setLaunching(adId);
    try {
      await createJob.mutateAsync({ kind: ANALYSIS_JOB_KIND, projectId: project.id, input: { source: "stored", ad_id: adId } });
      toast.success("Analyse lancée. Le rapport sera enregistré dans ce projet.");
    } catch (launchError) {
      toast.error(launchError instanceof Error ? launchError.message : "Le lancement n'a pas abouti.");
    } finally {
      setLaunching(null);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-body text-muted-foreground">
          <Megaphone className="size-4" aria-hidden /> Les publicités qui durent dans votre niche
        </h2>
        <p className="text-xs text-muted-foreground">
          {niche.data.name} · durée comptée de la première à la dernière diffusion connue.
        </p>
      </div>
      {isDemoSource(source.data) && (
        <p className="rounded-lg border bg-muted/50 px-4 py-2.5 text-body text-muted-foreground">
          Démonstration : ces publicités servent d'exemple et ne proviennent pas d'un vrai marché.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {ads.data.map((ad) => (
        <AdCard
          key={ad.id}
          ad={ad}
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={launching !== null || !check.affordable}
              onClick={() => analyse(ad.id)}
            >
              {launching === ad.id ? "Lancement…" : launchLabel(check, "Analyser")}
            </Button>
          }
        />
      ))}
      </div>
    </section>
  );
}

export function CompetitionPage() {
  const project = useCurrentProject();
  const analyses = useAnalyses(project.id);
  const jobs = useProjectJobs(project.id);
  const nicheId = useProjectNicheId(project.id);

  const analysisJobs = (jobs.data ?? []).filter((job) => job.kind === ANALYSIS_JOB_KIND);
  const active = analysisJobs.filter(isActive);
  const recentFailures = analysisJobs
    .filter((job) => job.status === "failed" && Date.now() - Date.parse(job.updated_at) < RECENT_FAILURE_MS)
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-stat font-semibold">Concurrence</h1>
        <p className="text-sm text-muted-foreground">
          Collez le lien d'une publicité ou déposez sa capture : la créative et son texte sont analysés face à votre
          projet. Aucune dépense ni aucun résultat de l'annonceur n'est inventé.
        </p>
      </div>

      <section className="flex flex-col gap-4 rounded-card border bg-card shadow-card p-3">
        <h2 className="flex items-center gap-2 text-body text-muted-foreground">
          <ScanSearch className="size-4" aria-hidden /> Analyser une publicité
        </h2>
        <AnalysisForm project={project} />
      </section>

      {active.map((job) => <LiveJobProgress key={job.id} job={job} />)}
      {recentFailures.map((job) => <JobProgress key={job.id} job={job} />)}

      {analyses.isPending && <Skeleton className="h-24 w-full" />}
      {analyses.isError && <p className="text-sm text-destructive">Vos analyses n'ont pas pu être chargées.</p>}
      {(analyses.data?.length ?? 0) > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-body text-muted-foreground">
            <FileText className="size-4" aria-hidden /> Vos analyses
          </h2>
          {analyses.data!.map((analysis, index) => <AnalysisCard key={analysis.id} analysis={analysis} open={index === 0} />)}
        </section>
      )}

      {nicheId.data && <NicheAdsToAnalyse project={project} nicheId={nicheId.data} />}
    </div>
  );
}
