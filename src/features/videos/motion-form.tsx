import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CreditCost } from "@/features/credits/credit-cost";
import { useCreditCheck } from "@/features/credits/use-credits";
import { useCreateJob } from "@/features/jobs/use-jobs";
import { formatCredits } from "@/lib/format";
import type { CreatorMedia, MediaCatalog } from "./api";
import { MOTION_JOB_KIND, MOTION_STYLES, type MotionStyle, type Music, MUSICS, type VideoFormat } from "./config";
import { Choice, FormatPicker, voiceInput, VoicePicker, type VoiceValue } from "./pickers";
import type { ScriptDraft } from "./script-section";

/** Standard video: our animated templates with the script, the project's pictures, music and a voice. */
export function MotionForm({ projectId, language, catalog, clones, script, ensureSaved, onLaunched }: {
  projectId: string;
  language: "fr" | "en";
  catalog: MediaCatalog | undefined;
  clones: CreatorMedia[];
  script: ScriptDraft;
  ensureSaved(): Promise<boolean>;
  onLaunched(): void;
}) {
  const check = useCreditCheck(MOTION_JOB_KIND);
  const createJob = useCreateJob();
  const voices = catalog?.voices.available ? catalog.voices.items : [];
  const voicesSimulated = !!catalog?.voices.simulated;
  const [format, setFormat] = useState<VideoFormat>("9:16");
  const [style, setStyle] = useState<MotionStyle>("impact");
  const [music, setMusic] = useState<Music>("upbeat");
  const [useVisuals, setUseVisuals] = useState(true);
  // A real voice in the project's language by default; none while voices are only simulated.
  const [voice, setVoice] = useState<VoiceValue>(() => {
    const first = voices.find((v) => v.language === language);
    return first && !voicesSimulated ? `stock:${first.id}` : "none";
  });
  const [pending, setPending] = useState(false);

  async function launch() {
    setPending(true);
    try {
      if (!(await ensureSaved())) return;
      await createJob.mutateAsync({
        kind: MOTION_JOB_KIND,
        projectId,
        input: {
          format,
          style,
          music,
          voice: voiceInput(voice),
          use_visuals: useVisuals,
          script: { title: script.title.trim(), scenes: script.scenes },
        },
      });
      toast.success("Vidéo lancée. Vous pouvez fermer cette page : elle sera enregistrée dans le projet.");
      onLaunched();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <FormatPicker value={format} onChange={setFormat} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Gabarit animé</legend>
        <div role="radiogroup" aria-label="Gabarit animé" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(Object.keys(MOTION_STYLES) as MotionStyle[]).map((value) => (
            <Choice key={value} selected={style === value} onSelect={() => setStyle(value)}>
              <span className="flex gap-1" aria-hidden>
                {MOTION_STYLES[value].swatch.map((color) => (
                  <span key={color} className="size-4 rounded-full border" style={{ backgroundColor: color }} />
                ))}
              </span>
              <span className="text-sm font-medium">{MOTION_STYLES[value].label}</span>
              <span className="text-xs text-muted-foreground">{MOTION_STYLES[value].description}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Musique</legend>
        <div role="radiogroup" aria-label="Musique" className="grid grid-cols-2 gap-2">
          {(Object.keys(MUSICS) as Music[]).map((value) => (
            <Choice key={value} selected={music === value} onSelect={() => setMusic(value)}>
              <span className="text-sm font-medium">{MUSICS[value]}</span>
            </Choice>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Composée pour chaque vidéo : libre de droits.</p>
      </fieldset>

      <VoicePicker value={voice} onChange={setVoice} voices={voices} clones={clones} allowNone />
      {voicesSimulated && voice !== "none" && (
        <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          Démonstration : le service de voix n'est pas encore activé, la voix sera silencieuse. Le texte et la musique
          restent bien présents.
        </p>
      )}

      <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4" checked={useVisuals} onChange={(e) => setUseVisuals(e.target.checked)} />
        <span className="flex flex-col">
          <span className="font-medium">Utiliser les visuels du projet</span>
          <span className="text-xs text-muted-foreground">
            Vos visuels publicitaires et la couverture de l'ebook illustrent les scènes.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-2">
        <CreditCost check={check} />
        <Button type="button" size="lg" disabled={pending || !check.affordable} onClick={launch}>
          {pending ? "Lancement…" : `Créer la vidéo${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
        </Button>
        <p className="text-xs text-muted-foreground">Vidéo en Full HD, sans filigrane, téléchargeable dès qu'elle est prête.</p>
      </div>
    </div>
  );
}
