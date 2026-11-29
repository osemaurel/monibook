import { useQuery } from "@tanstack/react-query";
import { compressCover } from "@/features/projects/cover";
import type { Tables } from "@/lib/database.types";
import { type StorageBucket, uploadUserFile } from "@/lib/storage";
import { supabase } from "@/lib/supabase";

/** The report the analysis writes, stored as is in ad_analyses.report. */
export interface AdReport {
  product: string;
  audience: string;
  angle: string;
  promise_structure: string;
  trigger: string;
  strengths: string[];
  weaknesses: string[];
  positioning: string;
  untapped_angles: string[];
  /** Only when the delivery dates are known, and always worded as a hypothesis. */
  profitability_hypothesis: string | null;
}

export interface Analysis {
  id: string;
  jobId: string;
  createdAt: string;
  sourceKind: "link" | "upload" | "stored";
  adId: string | null;
  sourceUrl: string | null;
  creative: { bucket: StorageBucket; path: string } | null;
  advertiser: string | null;
  startedOn: string | null;
  lastShownOn: string | null;
  stopped: boolean | null;
  lastSeenActiveAt: string | null;
  durationDays: number | null;
  report: AdReport;
}

const ANALYSIS_COLUMNS =
  "id, job_id, created_at, source_kind, ad_id, source_url, creative_bucket, creative_path, advertiser_name, started_on, last_shown_on, stopped, last_seen_active_at, duration_days, report";

type AnalysisRow = Pick<
  Tables<"ad_analyses">,
  | "id"
  | "job_id"
  | "created_at"
  | "source_kind"
  | "ad_id"
  | "source_url"
  | "creative_bucket"
  | "creative_path"
  | "advertiser_name"
  | "started_on"
  | "last_shown_on"
  | "stopped"
  | "last_seen_active_at"
  | "duration_days"
  | "report"
>;

function toAnalysis(row: AnalysisRow): Analysis {
  const bucket = row.creative_bucket === "assets" || row.creative_bucket === "ad-creatives" ? row.creative_bucket : null;
  return {
    id: row.id,
    jobId: row.job_id,
    createdAt: row.created_at,
    sourceKind: row.source_kind as Analysis["sourceKind"],
    adId: row.ad_id,
    sourceUrl: row.source_url,
    creative: bucket && row.creative_path ? { bucket, path: row.creative_path } : null,
    advertiser: row.advertiser_name,
    startedOn: row.started_on,
    lastShownOn: row.last_shown_on,
    stopped: row.stopped,
    lastSeenActiveAt: row.last_seen_active_at,
    durationDays: row.duration_days,
    report: row.report as unknown as AdReport,
  };
}

/** The project's reports, newest first. Under "jobs": refreshed when an analysis finishes. */
export function useAnalyses(projectId: string) {
  return useQuery({
    queryKey: ["jobs", "analyses", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ad_analyses")
        .select(ANALYSIS_COLUMNS)
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data.map(toAnalysis);
    },
  });
}

/** The niche the project was created from, if any. */
export function useProjectNicheId(projectId: string) {
  return useQuery({
    queryKey: ["projects", projectId, "niche"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("niche_id").eq("id", projectId).maybeSingle();
      if (error) throw error;
      return data?.niche_id ?? null;
    },
  });
}

/** Compresses the screenshot on the device, then stores it in the project's competition folder. */
export async function uploadScreenshot(userId: string, projectId: string, file: File): Promise<string> {
  const { blob, extension } = await compressCover(file);
  return uploadUserFile(`${userId}/${projectId}/competition/uploads/${crypto.randomUUID()}.${extension}`, blob);
}
