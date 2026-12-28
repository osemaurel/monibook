import { ImagePlus, Mic, UserRound } from "lucide-react";
import { type ChangeEvent, useState } from "react";
import { toast } from "sonner";
import { StickyActions } from "@/components/creation-kit";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useUserId } from "@/features/auth/auth-provider";
import { CreditCost } from "@/features/credits/credit-cost";
import { useCreditCheck } from "@/features/credits/use-credits";
import { isActive } from "@/features/jobs/jobs-cache";
import { LiveJobProgress } from "@/features/jobs/live-job";
import { useCreateJob } from "@/features/jobs/use-jobs";
import { ACCEPTED_COVER_TYPES, MAX_COVER_INPUT_BYTES } from "@/features/projects/cover";
import { formatCredits } from "@/lib/format";
import {
  ACCEPTED_SAMPLE_TYPES,
  type CreatorMedia,
  MAX_SAMPLE_BYTES,
  type MediaCatalog,
  sampleExtension,
  uploadAvatarPhoto,
  uploadVoiceSample,
  useLatestJob,
} from "./api";
import { AVATAR_CREATE_JOB_KIND, AVATAR_JOB_KIND, type VideoFormat, VOICE_CLONE_JOB_KIND } from "./config";
import { Choice, FormatPicker, voiceInput, VoicePicker, type VoiceValue } from "./pickers";
import type { ScriptDraft } from "./script-section";

function LatestProgress({ projectId, kind }: { projectId: string; kind: string }) {
  const latest = useLatestJob(projectId, kind);
  return latest.data && isActive(latest.data) ? <LiveJobProgress job={latest.data} /> : null;
}

/** A presenter made from a photo of the creator, reusable in all their projects. */
function CreateAvatarPanel({ projectId }: { projectId: string }) {
  const userId = useUserId();
  const check = useCreditCheck(AVATAR_CREATE_JOB_KIND);
  const createJob = useCreateJob();
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_COVER_TYPES.split(",").includes(file.type)) return toast.error("Choisissez une photo JPEG, PNG ou WebP.");
    if (file.size > MAX_COVER_INPUT_BYTES) return toast.error("Cette photo dépasse 15 Mo.");
    setPhoto(file);
  }

  async function launch() {
    if (!photo || !name.trim()) return;
    setPending(true);
    try {
      const photoPath = await uploadAvatarPhoto(userId, projectId, photo).catch(() => {
        throw new Error("La photo n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.");
      });
      await createJob.mutateAsync({ kind: AVATAR_CREATE_JOB_KIND, projectId, input: { name: name.trim(), photo_path: photoPath } });
      toast.success("Création de l'avatar lancée. Il apparaîtra dans la liste des présentateurs.");
      setName("");
      setPhoto(null);
      setConsent(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-muted/40 p-3">
      <p className="text-body font-semibold">Créer un avatar depuis une photo</p>
      <LatestProgress projectId={projectId} kind={AVATAR_CREATE_JOB_KIND} />
      <Field>
        <FieldLabel htmlFor="avatar-name">Nom de l'avatar</FieldLabel>
        <Input id="avatar-name" maxLength={60} placeholder="Ex. : Moi au bureau" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel>Photo</FieldLabel>
        <Button type="button" variant="outline" asChild>
          <label htmlFor="avatar-photo" className="cursor-pointer">
            <ImagePlus /> {photo ? photo.name : "Choisir une photo"}
          </label>
        </Button>
        <input id="avatar-photo" type="file" accept={ACCEPTED_COVER_TYPES} className="sr-only" onChange={pick} />
        <FieldDescription>De face, bien éclairée, visage dégagé. Compressée avant l'envoi.</FieldDescription>
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Cette photo me représente, ou la personne photographiée a donné son accord.</span>
      </label>
      <CreditCost check={check} />
      <Button type="button" disabled={pending || !photo || !name.trim() || !consent || !check.affordable} onClick={launch}>
        {pending ? "Envoi…" : `Créer l'avatar${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
      </Button>
    </div>
  );
}

/** A voice cloned from a sample, only with the explicit consent of its owner. */
function CloneVoicePanel({ projectId }: { projectId: string }) {
  const userId = useUserId();
  const check = useCreditCheck(VOICE_CLONE_JOB_KIND);
  const createJob = useCreateJob();
  const [name, setName] = useState("");
  const [sample, setSample] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!sampleExtension(file)) return toast.error("Choisissez un enregistrement MP3, M4A, WAV, OGG ou WebM.");
    if (file.size > MAX_SAMPLE_BYTES) return toast.error("Cet enregistrement dépasse 10 Mo.");
    setSample(file);
  }

  async function launch() {
    if (!sample || !name.trim() || !consent) return;
    setPending(true);
    try {
      const samplePath = await uploadVoiceSample(userId, projectId, sample).catch(() => {
        throw new Error("L'enregistrement n'a pas pu être envoyé. Vérifiez votre connexion et réessayez.");
      });
      await createJob.mutateAsync({
        kind: VOICE_CLONE_JOB_KIND,
        projectId,
        input: { name: name.trim(), sample_path: samplePath, consent: true },
      });
      toast.success("Clonage lancé. La voix apparaîtra dans la liste des voix.");
      setName("");
      setSample(null);
      setConsent(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le lancement n'a pas abouti.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-muted/40 p-3">
      <p className="text-body font-semibold">Cloner votre voix</p>
      <LatestProgress projectId={projectId} kind={VOICE_CLONE_JOB_KIND} />
      <Field>
        <FieldLabel htmlFor="voice-name">Nom de la voix</FieldLabel>
        <Input id="voice-name" maxLength={60} placeholder="Ex. : Ma voix" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel>Enregistrement</FieldLabel>
        <Button type="button" variant="outline" asChild>
          <label htmlFor="voice-sample" className="cursor-pointer">
            <Mic /> {sample ? sample.name : "Choisir ou enregistrer un extrait"}
          </label>
        </Button>
        <input id="voice-sample" type="file" accept={ACCEPTED_SAMPLE_TYPES} className="sr-only" onChange={pick} />
        <FieldDescription>De 30 secondes à 2 minutes, au calme, en parlant naturellement. 10 Mo maximum.</FieldDescription>
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          Cette voix est la mienne, ou son propriétaire m'a autorisé à la cloner. Je ne l'utiliserai pas pour me faire
          passer pour quelqu'un d'autre.
        </span>
      </label>
      <CreditCost check={check} />
      <Button type="button" disabled={pending || !sample || !name.trim() || !consent || !check.affordable} onClick={launch}>
        {pending ? "Envoi…" : `Cloner la voix${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
      </Button>
    </div>
  );
}

/** Premium video: a presenter speaks the script's voice-over. */
export function AvatarForm({ projectId, language, catalog, avatars, clones, script, ensureSaved, onLaunched }: {
  projectId: string;
  language: "fr" | "en";
  catalog: MediaCatalog;
  avatars: CreatorMedia[];
  clones: CreatorMedia[];
  script: ScriptDraft;
  ensureSaved(): Promise<boolean>;
  onLaunched(): void;
}) {
  const check = useCreditCheck(AVATAR_JOB_KIND);
  const createJob = useCreateJob();
  const stock = catalog.avatars.items;
  const voices = catalog.voices.available ? catalog.voices.items : [];
  const [format, setFormat] = useState<VideoFormat>("9:16");
  const [avatar, setAvatar] = useState<string>(() => (stock[0] ? `stock:${stock[0].id}` : ""));
  const [voice, setVoice] = useState<VoiceValue>(() => {
    const first = voices.find((v) => v.language === language) ?? voices[0];
    return first ? `stock:${first.id}` : "";
  });
  const [extra, setExtra] = useState<"avatar" | "voice" | null>(null);
  const [pending, setPending] = useState(false);
  const simulated = catalog.avatars.simulated || catalog.voices.simulated;

  async function launch() {
    const [avatarKind, avatarId] = avatar.split(":");
    const voiceChoice = voiceInput(voice);
    if (!avatarId || !voiceChoice) return;
    setPending(true);
    try {
      if (!(await ensureSaved())) return;
      await createJob.mutateAsync({
        kind: AVATAR_JOB_KIND,
        projectId,
        input: {
          format,
          avatar: { kind: avatarKind, id: avatarId },
          voice: voiceChoice,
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
    <div className="flex flex-col gap-4">
      <p className="text-body text-muted-foreground">
        Un présentateur lit la voix off de votre script, face caméra. Les textes à l'écran ne sont pas utilisés.
      </p>
      {simulated && (
        <p className="rounded-lg border bg-muted/50 px-4 py-2.5 text-body text-muted-foreground">
          Démonstration : le service de présentateurs n'est pas encore activé. Les présentateurs et les voix proposés
          sont des exemples et la vidéo obtenue est une courte vidéo de test.
        </p>
      )}
      <FormatPicker value={format} onChange={setFormat} />

      <fieldset className="flex min-w-0 flex-col gap-3 rounded-card border bg-card shadow-card p-3">
        <legend className="float-left mb-1 w-full text-body text-muted-foreground">Présentateur</legend>
        <div role="radiogroup" aria-label="Présentateur" className="grid grid-cols-3 gap-2">
          {avatars.map((a) => (
            <Choice key={a.id} selected={avatar === `photo:${a.id}`} onSelect={() => setAvatar(`photo:${a.id}`)} className="items-center text-center">
              <span aria-hidden className="flex aspect-[3/4] w-full items-center justify-center rounded-md bg-muted text-lg font-semibold">
                {a.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-medium">{a.name}</span>
            </Choice>
          ))}
          {stock.map((a) => (
            <Choice key={a.id} selected={avatar === `stock:${a.id}`} onSelect={() => setAvatar(`stock:${a.id}`)} className="items-center text-center">
              <img src={a.preview} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-md object-cover" />
              <span className="text-xs font-medium">{a.name}</span>
            </Choice>
          ))}
        </div>
        <Button type="button" variant="ghost" className="self-start" onClick={() => setExtra(extra === "avatar" ? null : "avatar")}>
          <ImagePlus /> {extra === "avatar" ? "Fermer" : "Créer un avatar depuis une photo"}
        </Button>
        {extra === "avatar" && <CreateAvatarPanel projectId={projectId} />}
      </fieldset>

      <div className="flex flex-col gap-2">
        <VoicePicker value={voice} onChange={setVoice} voices={voices} clones={clones} allowNone={false} />
        <Button type="button" variant="ghost" className="self-start" onClick={() => setExtra(extra === "voice" ? null : "voice")}>
          <Mic /> {extra === "voice" ? "Fermer" : "Cloner votre voix"}
        </Button>
        {extra === "voice" && <CloneVoicePanel projectId={projectId} />}
      </div>

      <p className="text-caption text-muted-foreground">
        Vidéo HD sans filigrane. La création prend quelques minutes ; vos crédits sont débités seulement si la vidéo
        est livrée.
      </p>
      <StickyActions>
        <CreditCost check={check} className="w-auto flex-1 sm:flex-none" />
        <Button type="button" disabled={pending || !avatar || !voice || !check.affordable} onClick={launch}>
          <UserRound data-icon="inline-start" />
          {pending ? "Lancement…" : `Créer la vidéo avatar${check.cost !== undefined ? ` · ${formatCredits(check.cost)}` : ""}`}
        </Button>
      </StickyActions>
    </div>
  );
}
