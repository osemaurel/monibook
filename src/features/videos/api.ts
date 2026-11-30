import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { compressCover } from "@/features/projects/cover";
import { JOB_COLUMNS, type JobView } from "@/features/jobs/jobs-cache";
import type { Json } from "@/lib/database.types";
import { uploadUserFile } from "@/lib/storage";
import { supabase } from "@/lib/supabase";
import { type ScriptScene, VIDEO_JOB_KINDS, type VideoFormat } from "./config";

export interface VideoScript {
  id: string;
  title: string;
  scenes: ScriptScene[];
  updatedAt: string;
}

// Under "jobs": refreshed whenever a job of the user changes status (a script written, a video made).
const keys = {
  script: (projectId: string) => ["jobs", "videos", "script", projectId] as const,
  source: (projectId: string) => ["ebook", "videos", "source", projectId] as const,
  videos: (projectId: string) => ["jobs", "videos", "list", projectId] as const,
  latest: (projectId: string, kind: string) => ["jobs", "videos", "latest", projectId, kind] as const,
  avatars: ["jobs", "videos", "my-avatars"] as const,
  voices: ["jobs", "videos", "my-voices"] as const,
  catalog: ["media-catalog"] as const,
};

export function useVideoScript(projectId: string) {
  return useQuery({
    queryKey: keys.script(projectId),
    queryFn: async (): Promise<VideoScript | null> => {
      const { data, error } = await supabase
        .from("video_scripts")
        .select("id, title, scenes, updated_at")
        .eq("project_id", projectId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { id: data.id, title: data.title, scenes: data.scenes as unknown as ScriptScene[], updatedAt: data.updated_at };
    },
  });
}

export function useSaveVideoScript(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ title, scenes }: { title: string; scenes: ScriptScene[] }) => {
      const clean = scenes.map((s) => ({ on_screen: s.on_screen.trim(), voiceover: s.voiceover.trim() }));
      const { error } = await supabase
        .from("video_scripts")
        .update({ title: title.trim(), scenes: clean as unknown as Json })
        .eq("project_id", projectId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.script(projectId) }),
  });
}

/** The script is written from the ebook summary once the creator validated it (step 4 of the ebook). */
export function useScriptSource(projectId: string) {
  return useQuery({
    queryKey: keys.source(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from("ebooks").select("step, summary").eq("project_id", projectId)
        .maybeSingle();
      if (error) throw error;
      return { hasEbook: !!data, summaryValidated: !!data && data.step >= 4 && !!data.summary };
    },
  });
}

export interface VideoAssetContent {
  type?: "motion_video" | "avatar_video";
  format?: VideoFormat;
  poster_path?: string | null;
  duration_ms?: number | null;
  width?: number | null;
  height?: number | null;
  simulated_video?: boolean;
  simulated_voice?: boolean;
}

export interface VideoAsset {
  id: string;
  title: string | null;
  status: "pending" | "ready" | "failed";
  path: string | null;
  sizeBytes: number | null;
  content: VideoAssetContent;
}

export interface VideoItem {
  job: JobView;
  asset: VideoAsset | null;
}

/** The project's video generations, newest first, each with its video (made, being made or abandoned). */
export function useProjectVideos(projectId: string) {
  return useQuery({
    queryKey: keys.videos(projectId),
    queryFn: async (): Promise<VideoItem[]> => {
      const [jobs, assets] = await Promise.all([
        supabase
          .from("jobs")
          .select(JOB_COLUMNS)
          .eq("project_id", projectId)
          .in("kind", VIDEO_JOB_KINDS)
          .order("created_at", { ascending: false })
          .limit(30),
        supabase
          .from("assets")
          .select("id, job_id, title, status, storage_path, size_bytes, content")
          .eq("project_id", projectId)
          .eq("kind", "video")
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (jobs.error) throw jobs.error;
      if (assets.error) throw assets.error;
      const byJob = new Map(assets.data.filter((a) => a.job_id).map((a) => [a.job_id!, a]));
      return jobs.data.map((job) => {
        const row = byJob.get(job.id);
        return {
          job,
          asset: row
            ? {
              id: row.id,
              title: row.title,
              status: row.status,
              path: row.storage_path,
              sizeBytes: row.size_bytes,
              content: (row.content ?? {}) as VideoAssetContent,
            }
            : null,
        };
      });
    },
  });
}

/** Most recent generation of one kind in the project (script, avatar, voice), to follow it live. */
export function useLatestJob(projectId: string, kind: string) {
  return useQuery({
    queryKey: keys.latest(projectId, kind),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select(JOB_COLUMNS)
        .eq("project_id", projectId)
        .eq("kind", kind)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export interface StockVoice {
  id: string;
  name: string;
  language: "fr" | "en";
  gender: "female" | "male";
  description: string;
}

export interface StockAvatar {
  id: string;
  name: string;
  description: string;
  preview: string;
}

interface CatalogPart<T> {
  available: boolean;
  simulated: boolean;
  items: T[];
}

export interface MediaCatalog {
  voices: CatalogPart<StockVoice>;
  avatars: CatalogPart<StockAvatar>;
}

/** Voices and presenters on offer; a part whose service is unavailable comes back empty. */
export function useMediaCatalog() {
  return useQuery({
    queryKey: keys.catalog,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<MediaCatalog>("media-catalog", { body: {} });
      if (error || !data) throw error ?? new Error("catalogue indisponible");
      return data;
    },
  });
}

export interface CreatorMedia {
  id: string;
  name: string;
  createdAt: string;
}

/** The creator's own presenters (from a photo), usable in all their projects. */
export function useMyAvatars() {
  return useQuery({
    queryKey: keys.avatars,
    queryFn: async (): Promise<CreatorMedia[]> => {
      const { data, error } = await supabase.from("video_avatars").select("id, name, created_at").order("created_at", {
        ascending: false,
      });
      if (error) throw error;
      return data.map((a) => ({ id: a.id, name: a.name, createdAt: a.created_at }));
    },
  });
}

/** The creator's cloned voices. */
export function useMyVoices() {
  return useQuery({
    queryKey: keys.voices,
    queryFn: async (): Promise<CreatorMedia[]> => {
      const { data, error } = await supabase.from("voice_clones").select("id, name, created_at").order("created_at", {
        ascending: false,
      });
      if (error) throw error;
      return data.map((v) => ({ id: v.id, name: v.name, createdAt: v.created_at }));
    },
  });
}

export const ACCEPTED_SAMPLE_TYPES = "audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/webm";
export const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;
const SAMPLE_EXTENSIONS: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
};

export function sampleExtension(file: File): string | null {
  return SAMPLE_EXTENSIONS[file.type.split(";")[0]] ?? null;
}

const sourcePath = (userId: string, projectId: string, extension: string) =>
  `${userId}/${projectId}/videos/sources/${crypto.randomUUID()}.${extension}`;

/** The photo is resized and compressed on the device before it is sent. */
export async function uploadAvatarPhoto(userId: string, projectId: string, file: File): Promise<string> {
  const { blob, extension } = await compressCover(file);
  return uploadUserFile(sourcePath(userId, projectId, extension), blob);
}

export async function uploadVoiceSample(userId: string, projectId: string, file: File): Promise<string> {
  const extension = sampleExtension(file);
  if (!extension) throw new Error("format audio non pris en charge");
  return uploadUserFile(sourcePath(userId, projectId, extension), file);
}

/** Saves the original video file: the browser downloads it directly, without holding it in memory. */
export async function downloadVideo(path: string, filename: string): Promise<void> {
  const { data, error } = await supabase.storage.from("assets").createSignedUrl(path, 600, { download: filename });
  if (error) throw error;
  const link = document.createElement("a");
  link.href = data.signedUrl;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}
