import { FileText, Lock, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { CreditCost } from "@/features/credits/credit-cost";
import { useCreditCheck } from "@/features/credits/use-credits";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { useCreateJob } from "@/features/jobs/use-jobs";
import { formatCredits, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLatestJob, useScriptSource } from "./api";
import {
  MAX_SCENES,
  MIN_SCENES,
  ON_SCREEN_MAX,
  SCRIPT_JOB_KIND,
  SCRIPT_LENGTHS,
  type ScriptLength,
  type ScriptScene,
  sceneLabel,
  spokenSeconds,
  TITLE_MAX,
  TOTAL_VOICEOVER_MAX,
  VOICEOVER_MAX,
  voiceoverLength,
} from "./config";

export interface ScriptDraft {
  title: string;
  scenes: ScriptScene[];
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={cn("text-xs tabular-nums", value > max ? "text-destructive" : "text-muted-foreground")}>
      {formatInteger(value)}/{formatInteger(max)}
    </span>
  );
}

/** Asks for a script written from the validated ebook summary; replaces the current one if any. */
function WriteScriptForm({ projectId, replacing }: { projectId: string; replacing: boolean }) {
  const check = useCreditCheck(SCRIPT_JOB_KIND);
  const createJob = useCreateJob();
  const [length, setLength] = useState<ScriptLength>("standard");
  const [instructions, setInstructions] = useState("");
  const [confirming, setConfirming] = useState(false);

  async function launch() {
    try {
      await createJob.mutateAsync({
        kind: SCRIPT_JOB_KIND,
        projectId,
        input: { length, ...(instructions.trim() ? { instructions: instructions.trim() } : {}) },
      });
      toast.success("Écriture du script lancée. Il apparaîtra ici, prêt à être modifié.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    }
  }

  const label = `${replacing ? "Réécrire" : "Écrire"} le script${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-3 rounded-card border bg-card shadow-card p-3">
        <legend className="float-left mb-1 w-full text-body text-muted-foreground">Durée</legend>
        <div role="radiogroup" aria-label="Durée" className="grid grid-cols-2 gap-2">
          {(Object.keys(SCRIPT_LENGTHS) as ScriptLength[]).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={length === value}
              onClick={() => setLength(value)}
              className={cn("flex flex-col rounded-xl border bg-card shadow-card p-3 text-left transition-[border-color,box-shadow] hover:border-foreground/35", length === value && "border-brand ring-1 ring-brand")}
            >
              <span className="text-sm font-medium">{SCRIPT_LENGTHS[value].label}</span>
              <span className="text-xs text-muted-foreground">{SCRIPT_LENGTHS[value].description}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <Field>
        <FieldLabel htmlFor="script-instructions">Consignes (facultatif)</FieldLabel>
        <Textarea
          id="script-instructions"
          rows={2}
          maxLength={500}
          placeholder="Ex. : insistez sur le prix, ton humoristique…"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </Field>
      <CreditCost check={check} />
      <Button
        type="button"
        size="lg"
        variant={replacing ? "outline" : "default"}
        disabled={createJob.isPending || !check.affordable}
        onClick={() => (replacing ? setConfirming(true) : launch())}
      >
        {createJob.isPending ? "Lancement…" : label}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remplacer le script actuel ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le nouveau script remplacera celui-ci, modifications comprises. Les vidéos déjà créées ne changent pas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={launch}>{label}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SceneEditor({ scene, index, count, onChange, onRemove }: {
  scene: ScriptScene;
  index: number;
  count: number;
  onChange(scene: ScriptScene): void;
  onRemove?: () => void;
}) {
  const id = `scene-${index}`;
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card shadow-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-body font-semibold">
          <span className="grid size-6 place-items-center rounded-full border bg-muted text-micro font-semibold tabular-nums">{index + 1}</span>
          {sceneLabel(index, count)}
        </p>
        {onRemove && (
          <Button type="button" variant="ghost" size="icon" aria-label={`Supprimer la scène ${index + 1}`} onClick={onRemove}>
            <Trash2 />
          </Button>
        )}
      </div>
      <Field>
        <div className="flex items-baseline justify-between gap-2">
          <FieldLabel htmlFor={`${id}-screen`}>Texte à l'écran</FieldLabel>
          <Counter value={scene.on_screen.trim().length} max={ON_SCREEN_MAX} />
        </div>
        <Input
          id={`${id}-screen`}
          value={scene.on_screen}
          onChange={(e) => onChange({ ...scene, on_screen: e.target.value })}
        />
      </Field>
      <Field>
        <div className="flex items-baseline justify-between gap-2">
          <FieldLabel htmlFor={`${id}-voice`}>Voix off</FieldLabel>
          <Counter value={scene.voiceover.trim().length} max={VOICEOVER_MAX} />
        </div>
        <Textarea
          id={`${id}-voice`}
          rows={3}
          value={scene.voiceover}
          onChange={(e) => onChange({ ...scene, voiceover: e.target.value })}
        />
      </Field>
    </li>
  );
}

/** Script of the project's videos: written from the validated ebook summary, then edited freely. */
export function ScriptSection({ projectId, draft, onChange, dirty, error, saving, onSave, hasScript }: {
  projectId: string;
  draft: ScriptDraft | null;
  onChange(draft: ScriptDraft): void;
  dirty: boolean;
  error: string | null;
  saving: boolean;
  onSave(): void;
  hasScript: boolean;
}) {
  const source = useScriptSource(projectId);
  const latest = useLatestJob(projectId, SCRIPT_JOB_KIND);
  const [rewriting, setRewriting] = useState(false);

  if (source.isPending || latest.isPending) return <Skeleton className="h-40 w-full rounded-card" />;
  const writing = latest.data && isActive(latest.data) ? latest.data : null;

  if (!source.data?.summaryValidated && !hasScript) {
    return (
      <div className="flex flex-col gap-3 rounded-card border bg-card shadow-card p-3 sm:flex-row sm:items-center">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <Lock className="size-4" aria-hidden />
        </span>
        <p className="flex-1 text-body text-muted-foreground">
          Le script s'écrit à partir du résumé de l'ebook de ce projet. {source.data?.hasEbook
            ? "Validez d'abord le résumé dans l'ebook, puis revenez ici."
            : "Commencez l'ebook et validez son résumé, puis revenez ici."}
        </p>
        <Button variant="secondary" size="sm" className="self-start sm:self-center" asChild>
          <Link to={`/projets/${projectId}/ebook`}><FileText data-icon="inline-start" /> Ouvrir l'ebook</Link>
        </Button>
      </div>
    );
  }

  if (!hasScript || !draft) {
    return (
      <div className="flex flex-col gap-4">
        {writing ? <LiveJobProgress job={writing} /> : (
          <>
            <p className="text-sm text-muted-foreground">
              Monibook écrit un script à partir du résumé validé de votre ebook : une accroche, les bénéfices, puis
              l'appel à l'action. Vous pourrez tout modifier avant de créer la vidéo.
            </p>
            <WriteScriptForm projectId={projectId} replacing={false} />
          </>
        )}
      </div>
    );
  }

  const scenes = draft.scenes;
  const total = voiceoverLength(scenes);
  const update = (index: number, scene: ScriptScene) =>
    onChange({ ...draft, scenes: scenes.map((s, i) => (i === index ? scene : s)) });
  const remove = (index: number) => onChange({ ...draft, scenes: scenes.filter((_, i) => i !== index) });
  // A new scene goes before the call to action, which stays last.
  const add = () =>
    onChange({ ...draft, scenes: [...scenes.slice(0, -1), { on_screen: "", voiceover: "" }, scenes[scenes.length - 1]] });

  return (
    <div className="flex flex-col gap-4">
      {writing && <LiveJobProgress job={writing} />}
      <Field>
        <div className="flex items-baseline justify-between gap-2">
          <FieldLabel htmlFor="script-title">Titre de la vidéo</FieldLabel>
          <Counter value={draft.title.trim().length} max={TITLE_MAX} />
        </div>
        <Input id="script-title" value={draft.title} onChange={(e) => onChange({ ...draft, title: e.target.value })} />
        <FieldDescription>Pour retrouver la vidéo ; il n'apparaît pas à l'écran.</FieldDescription>
      </Field>
      <ol className="flex flex-col gap-3">
        {scenes.map((scene, i) => (
          <SceneEditor
            key={i}
            scene={scene}
            index={i}
            count={scenes.length}
            onChange={(s) => update(i, s)}
            onRemove={scenes.length > MIN_SCENES && i > 0 && i < scenes.length - 1 ? () => remove(i) : undefined}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn("text-xs", total > TOTAL_VOICEOVER_MAX ? "text-destructive" : "text-muted-foreground")}>
          Voix off : {formatInteger(total)}/{formatInteger(TOTAL_VOICEOVER_MAX)} caractères · environ {spokenSeconds(scenes)} s
        </p>
        {scenes.length < MAX_SCENES && (
          <Button type="button" variant="ghost" size="sm" onClick={add}>
            <Plus /> Ajouter une scène
          </Button>
        )}
      </div>
      {dirty && error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="button" variant={dirty ? "default" : "outline"} disabled={!dirty || saving || !!error} onClick={onSave}>
        {saving ? "Enregistrement…" : dirty ? "Enregistrer le script" : "Script enregistré"}
      </Button>

      {source.data?.summaryValidated && !writing && (
        <div className="flex flex-col gap-3 border-t pt-3">
          <Button type="button" variant="ghost" className="self-start" onClick={() => setRewriting((v) => !v)}>
            {rewriting ? "Fermer" : "Réécrire le script depuis le résumé"}
          </Button>
          {rewriting && <WriteScriptForm projectId={projectId} replacing />}
        </div>
      )}
    </div>
  );
}
