import type { SupabaseClient } from "../deps.ts";
import type { VideoStore } from "./types.ts";

function check(error: { message: string } | null, action: string) {
  if (error) throw new Error(`${action}: ${error.message}`);
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
/** The renderer refuses bigger inputs. */
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export function createSupabaseVideoStore(admin: SupabaseClient): VideoStore {
  async function media(table: "video_avatars" | "voice_clones", userId: string, id: string) {
    const { data, error } = await admin.from(table).select("name, ref").eq("id", id).eq("user_id", userId)
      .maybeSingle();
    check(error, `read ${table}`);
    return data ? { name: data.name as string, ref: data.ref as string } : null;
  }

  async function savedByJob(table: "video_avatars" | "voice_clones", jobId: string) {
    const { data, error } = await admin.from(table).select("id").eq("job_id", jobId).maybeSingle();
    check(error, `read ${table}`);
    return data ? (data.id as string) : null;
  }

  return {
    async validatedSummary(projectId) {
      const { data, error } = await admin.from("ebooks").select("summary, step").eq("project_id", projectId)
        .maybeSingle();
      check(error, "read ebook summary");
      return data && data.step >= 4 && data.summary ? (data.summary as string) : null;
    },
    async saveScript({ userId, projectId, jobId, title, scenes }) {
      const { data, error } = await admin
        .from("video_scripts")
        .upsert({ user_id: userId, project_id: projectId, job_id: jobId, title, scenes }, {
          onConflict: "project_id",
        })
        .select("id")
        .single();
      check(error, "save video script");
      return data!.id as string;
    },
    async projectImages(projectId, userId) {
      const { data, error } = await admin
        .from("assets")
        .select("storage_path, mime_type, size_bytes, content")
        .eq("project_id", projectId)
        .eq("user_id", userId)
        .eq("kind", "image")
        .eq("status", "ready")
        .not("storage_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(24);
      check(error, "read project images");
      return (data ?? [])
        .filter((a) =>
          IMAGE_TYPES.includes(a.mime_type ?? "") && Number(a.size_bytes ?? 0) <= MAX_IMAGE_BYTES
        )
        .map((a) => ({
          path: a.storage_path as string,
          mimeType: a.mime_type as string,
          format: typeof a.content?.format === "string" ? a.content.format : null,
        }));
    },
    avatar: (userId, id) => media("video_avatars", userId, id),
    voiceClone: (userId, id) => media("voice_clones", userId, id),
    async saveAvatar({ userId, jobId, name, photoPath, ref }) {
      const existing = await savedByJob("video_avatars", jobId);
      if (existing) return existing;
      const { data, error } = await admin.from("video_avatars")
        .insert({ user_id: userId, job_id: jobId, name, photo_path: photoPath, ref }).select("id").single();
      check(error, "save avatar");
      return data!.id as string;
    },
    async saveVoiceClone({ userId, jobId, name, samplePath, ref }) {
      const existing = await savedByJob("voice_clones", jobId);
      if (existing) return existing;
      const { data, error } = await admin.from("voice_clones")
        .insert({ user_id: userId, job_id: jobId, name, sample_path: samplePath, ref }).select("id").single();
      check(error, "save voice");
      return data!.id as string;
    },
    savedByJob,
  };
}
