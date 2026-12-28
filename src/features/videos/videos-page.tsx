import { Film } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageIntro } from "@/components/creation-kit";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCreditCosts } from "@/features/credits/use-credits";
import { useCurrentProject } from "@/features/projects/project-context";
import { formatCredits } from "@/lib/format";
import { useMediaCatalog, useMyAvatars, useMyVoices, useProjectVideos, useSaveVideoScript, useVideoScript } from "./api";
import { AvatarForm } from "./avatar-form";
import { AVATAR_JOB_KIND, MOTION_JOB_KIND, scriptError } from "./config";
import { MotionForm } from "./motion-form";
import { type ScriptDraft, ScriptSection } from "./script-section";
import { VideoCard } from "./video-card";

const same = (a: ScriptDraft | null, b: ScriptDraft | null) => JSON.stringify(a) === JSON.stringify(b);

function SectionTitle({ number, children }: { number: number; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lead font-semibold">
      <span className="grid size-6 place-items-center rounded-full bg-foreground text-micro font-bold text-background">{number}</span>
      {children}
    </h2>
  );
}

export function VideosPage() {
  const project = useCurrentProject();
  const script = useVideoScript(project.id);
  const save = useSaveVideoScript(project.id);
  const videos = useProjectVideos(project.id);
  const catalog = useMediaCatalog();
  const avatars = useMyAvatars();
  const clones = useMyVoices();
  const costs = useCreditCosts();
  const listRef = useRef<HTMLElement>(null);

  // The script being edited; reset whenever a new version is saved or written.
  const saved = useMemo<ScriptDraft | null>(
    () => (script.data ? { title: script.data.title, scenes: script.data.scenes } : null),
    [script.data],
  );
  const [draft, setDraft] = useState<ScriptDraft | null>(null);
  useEffect(() => setDraft(saved), [saved]);
  const dirty = !same(draft, saved);
  const error = draft ? scriptError(draft.title, draft.scenes) : null;

  async function saveScript(): Promise<boolean> {
    if (!draft) return false;
    if (error) {
      toast.error(error);
      return false;
    }
    try {
      await save.mutateAsync(draft);
      return true;
    } catch {
      toast.error("Le script n'a pas pu être enregistré. Vérifiez votre connexion et réessayez.");
      return false;
    }
  }

  /** A video always uses the script as shown: unsaved changes are saved first. */
  const ensureSaved = () => (dirty ? saveScript() : Promise.resolve(!error));
  const showList = () => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const premium = catalog.data?.avatars.available && costs.data?.[AVATAR_JOB_KIND] !== undefined;
  const items = videos.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageIntro
        title="Vidéos publicitaires"
        description="Un script tiré de votre ebook, puis une vidéo en motion design ou avec un présentateur, en 9:16 ou 16:9."
      />

      <section className="flex flex-col gap-3">
        <SectionTitle number={1}>Le script</SectionTitle>
        {script.isPending
          ? <Skeleton className="h-40 w-full" />
          : (
            <ScriptSection
              projectId={project.id}
              draft={draft}
              onChange={setDraft}
              dirty={dirty}
              error={error}
              saving={save.isPending}
              onSave={() => void saveScript()}
              hasScript={!!script.data}
            />
          )}
      </section>

      {draft && (
        <section className="flex flex-col gap-3">
          <SectionTitle number={2}>La vidéo</SectionTitle>
          {catalog.isPending || avatars.isPending || clones.isPending
            ? <Skeleton className="h-64 w-full" />
            : (
              <Tabs defaultValue="standard">
                {premium && (
                  <TabsList className="grid h-auto w-full grid-cols-2 rounded-xl">
                    <TabsTrigger value="standard" className="flex-col rounded-lg! py-1.5">
                      <span>Standard</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        Motion design{costs.data?.[MOTION_JOB_KIND] ? ` · ${formatCredits(costs.data[MOTION_JOB_KIND])}` : ""}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="premium" className="flex-col rounded-lg! py-1.5">
                      <span>Premium</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        Présentateur · {formatCredits(costs.data![AVATAR_JOB_KIND])}
                      </span>
                    </TabsTrigger>
                  </TabsList>
                )}
                <TabsContent value="standard" className="pt-3">
                  <MotionForm
                    projectId={project.id}
                    language={project.language === "en" ? "en" : "fr"}
                    catalog={catalog.data}
                    clones={clones.data ?? []}
                    script={draft}
                    ensureSaved={ensureSaved}
                    onLaunched={showList}
                  />
                </TabsContent>
                {premium && (
                  <TabsContent value="premium" className="pt-3">
                    <AvatarForm
                      projectId={project.id}
                      language={project.language === "en" ? "en" : "fr"}
                      catalog={catalog.data!}
                      avatars={avatars.data ?? []}
                      clones={clones.data ?? []}
                      script={draft}
                      ensureSaved={ensureSaved}
                      onLaunched={showList}
                    />
                  </TabsContent>
                )}
              </Tabs>
            )}
        </section>
      )}

      <section ref={listRef} className="flex scroll-mt-4 flex-col gap-3">
        <h2 className="flex items-center gap-2 text-body text-muted-foreground">
          <Film className="size-4" aria-hidden /> Vos vidéos {items.length > 0 && <span className="tabular-nums">{items.length}</span>}
        </h2>
        {videos.isPending && <Skeleton className="h-24 w-full" />}
        {videos.isError && <p className="text-sm text-destructive">Vos vidéos n'ont pas pu être chargées.</p>}
        {videos.isSuccess && items.length === 0 && (
          <EmptyState image={ILLUSTRATIONS.videos}>Aucune vidéo pour l'instant. Elles s'afficheront ici.</EmptyState>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => <VideoCard key={item.job.id} item={item} />)}
        </div>
      </section>
    </div>
  );
}
