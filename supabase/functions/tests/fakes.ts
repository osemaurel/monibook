import type { ChapterRecord, EbookRecord, EbookStore, FileStore } from "../_shared/ebook/types.ts";
import type { ProjectContext, ProjectStore } from "../_shared/projects/types.ts";
import type { AssetDraft, DataAccess, PendingAsset } from "../_shared/jobs/types.ts";
import type { CreatorMedia, ProjectImage, ScriptScene, VideoStore } from "../_shared/videos/types.ts";
import type { JobError } from "../_shared/jobs/errors.ts";
import type { JobStore } from "../_shared/jobs/runner.ts";
import type { BinaryFile } from "../_shared/services/types.ts";
import type { CreativeFetcher } from "../_shared/market/ads.ts";
import type { MarketStore } from "../_shared/market/types.ts";
import { memoryMarket, recordingFetcher } from "./market-fakes.ts";

export const USER = "00000000-0000-4000-8000-00000000000a";
export const PROJECT = "00000000-0000-4000-8000-0000000000b1";
export const EBOOK = "00000000-0000-4000-8000-0000000000e1";

export function sampleEbook(overrides: Partial<EbookRecord> = {}): EbookRecord {
  return {
    id: EBOOK,
    user_id: USER,
    project_id: PROJECT,
    subject: "Cuisiner sain en 15 minutes",
    template: "method_guide",
    title: "Cuisiner vite et bien",
    subtitle: null,
    summary: "Un guide pratique pour les étudiants pressés.",
    length: "short",
    tone: "Chaleureux et pédagogique",
    instructions: null,
    author_name: "Awa Diallo",
    bible: null,
    written_at: null,
    project: {
      name: "Cuisine express",
      niche: "Cuisine rapide",
      angle: "15 minutes",
      audience: "Étudiants",
      promise: "Cuisinez sain chaque jour",
      language: "fr",
    },
    ...overrides,
  };
}

export function sampleChapters(count: number): ChapterRecord[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-4000-8000-0000000c${String(i + 1).padStart(4, "0")}`,
    ebook_id: EBOOK,
    position: i + 1,
    title: `Chapitre du plan ${i + 1}`,
    brief: `Ce que couvre le chapitre ${i + 1}.`,
    content: null,
    summary: null,
    status: "pending",
  }));
}

export interface MemoryEbookStore extends EbookStore {
  ebook: EbookRecord;
  chapters: ChapterRecord[];
  log: string[];
}

export function memoryEbookStore(ebook: EbookRecord, chapters: ChapterRecord[] = []): MemoryEbookStore {
  const state = { ebook, chapters, log: [] as string[] };
  const chapter = (id: string) => state.chapters.find((c) => c.id === id)!;
  const store: MemoryEbookStore = {
    get ebook() {
      return state.ebook;
    },
    get chapters() {
      return state.chapters;
    },
    log: state.log,
    get: (id) => Promise.resolve(id === state.ebook.id ? structuredClone(state.ebook) : null),
    setTitleProposals(_, titles) {
      state.log.push(`titles:${titles.length}`);
      return Promise.resolve();
    },
    setSummary(_, summary) {
      state.ebook.summary = summary;
      state.log.push("summary");
      return Promise.resolve();
    },
    replaceOutline(_, chapters) {
      state.chapters = chapters.map((c, i) => ({
        ...sampleChapters(i + 1)[i],
        title: c.title,
        brief: c.brief,
      }));
      state.log.push(`outline:${chapters.length}`);
      return Promise.resolve();
    },
    setBible(_, bible) {
      state.ebook.bible = bible;
      state.log.push("bible");
      return Promise.resolve();
    },
    listChapters: () => Promise.resolve(structuredClone(state.chapters)),
    markChapterWriting(id) {
      chapter(id).status = "writing";
      return Promise.resolve();
    },
    saveChapter(id, content, summary) {
      Object.assign(chapter(id), { content, summary, status: "written" });
      state.log.push(`chapter:${chapter(id).position}`);
      return Promise.resolve();
    },
    finishWriting(_, notes) {
      state.ebook.written_at = new Date().toISOString();
      state.log.push(`finished:${notes.length > 0}`);
      return Promise.resolve();
    },
  };
  return store;
}

export function memoryFiles(): FileStore & { files: Map<string, BinaryFile>; uploads: string[] } {
  const files = new Map<string, BinaryFile>();
  const uploads: string[] = [];
  return {
    files,
    uploads,
    upload(path, file) {
      files.set(path, file);
      uploads.push(path);
      return Promise.resolve(file.data.byteLength);
    },
    download: (path) => Promise.resolve(files.get(path) ?? null),
    signedUrl: (path, seconds) => Promise.resolve(`https://storage.test/sign/${path}?expires=${seconds}`),
    signedUploadUrl: (path) => Promise.resolve(`https://storage.test/upload/${path}`),
    list(folder) {
      const prefix = `${folder}/`;
      const listed = [...files.entries()]
        .filter(([path]) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        .map(([path, file]) => ({ name: path.slice(prefix.length), sizeBytes: file.data.byteLength }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return Promise.resolve(listed);
    },
  };
}

export function sampleProject(overrides: Partial<ProjectContext> = {}): ProjectContext {
  return {
    id: PROJECT,
    userId: USER,
    name: "Cuisine express",
    niche: "Cuisine rapide",
    angle: "Recettes en 15 minutes",
    audience: "Étudiants et jeunes actifs",
    promise: "Cuisinez sain en 15 minutes par jour",
    priceFcfa: 1500,
    language: "fr",
    benefits: ["Des repas prêts en 15 minutes", "Moins de 2 000 FCFA par jour", "Des courses simples"],
    callToAction: "Je commande",
    guarantee: "Satisfait ou remboursé pendant 7 jours",
    coverPath: null,
    product: {
      title: "Cuisiner sain en 15 minutes",
      subtitle: "Le guide des étudiants pressés",
      author: "Awa Diallo",
      summary: "Un guide pratique pour cuisiner vite et bien.",
      chapterTitles: ["Les bases", "Les courses", "Les recettes"],
      coverPath: `${USER}/${PROJECT}/ebook/covers/cover-1.svg`,
    },
    ...overrides,
  };
}

export function memoryProjects(...projects: ProjectContext[]): ProjectStore {
  return { getContext: (id) => Promise.resolve(structuredClone(projects.find((p) => p.id === id) ?? null)) };
}

export interface MemoryVideos extends VideoStore {
  summary: string | null;
  scripts: Map<string, { id: string; jobId: string; title: string; scenes: ScriptScene[] }>;
  images: ProjectImage[];
  avatars: Map<string, CreatorMedia & { userId: string; jobId?: string; photoPath?: string }>;
  clones: Map<string, CreatorMedia & { userId: string; jobId?: string; samplePath?: string }>;
}

export function memoryVideos(
  summary: string | null = "Un guide pour cuisiner sain en 15 minutes.",
): MemoryVideos {
  const store: MemoryVideos = {
    summary,
    scripts: new Map(),
    images: [],
    avatars: new Map(),
    clones: new Map(),
    validatedSummary: () => Promise.resolve(store.summary),
    saveScript({ projectId, jobId, title, scenes }) {
      const id = store.scripts.get(projectId)?.id ?? crypto.randomUUID();
      store.scripts.set(projectId, { id, jobId, title, scenes });
      return Promise.resolve(id);
    },
    projectImages: () => Promise.resolve(structuredClone(store.images)),
    avatar(userId, id) {
      const a = store.avatars.get(id);
      return Promise.resolve(a && a.userId === userId ? { name: a.name, ref: a.ref } : null);
    },
    voiceClone(userId, id) {
      const v = store.clones.get(id);
      return Promise.resolve(v && v.userId === userId ? { name: v.name, ref: v.ref } : null);
    },
    async saveAvatar({ userId, jobId, name, photoPath, ref }) {
      const existing = await store.savedByJob("video_avatars", jobId);
      if (existing) return existing;
      const id = crypto.randomUUID();
      store.avatars.set(id, { userId, jobId, name, photoPath, ref });
      return id;
    },
    async saveVoiceClone({ userId, jobId, name, samplePath, ref }) {
      const existing = await store.savedByJob("voice_clones", jobId);
      if (existing) return existing;
      const id = crypto.randomUUID();
      store.clones.set(id, { userId, jobId, name, samplePath, ref });
      return id;
    },
    savedByJob(table, jobId) {
      const rows = table === "video_avatars" ? store.avatars : store.clones;
      return Promise.resolve([...rows.entries()].find(([, row]) => row.jobId === jobId)?.[0] ?? null);
    },
  };
  return store;
}

export function dataAccess(
  ebooks: EbookStore = memoryEbookStore(sampleEbook()),
  files = memoryFiles(),
  projects: ProjectStore = memoryProjects(sampleProject()),
  market: MarketStore = memoryMarket(),
  fetchCreative: CreativeFetcher = recordingFetcher(),
  videos: VideoStore = memoryVideos(),
): DataAccess {
  return { ebooks, files, projects, market, fetchCreative, videos };
}

export interface RecordedJob {
  progress: Array<[number, string]>;
  completed?: { output: Record<string, unknown>; assets: AssetDraft[] };
  failed?: { code: string; retryable: boolean; message: string };
  yielded: number;
  /** Delay asked for at each hand-over, in seconds. */
  delays: number[];
  /** The job's pending asset, kept across invocations like the database does. */
  pending?: PendingAsset & { kind: string; title: string; storage_path: string };
}

export function fakeJobStore(): JobStore & { recorded: RecordedJob } {
  const recorded: RecordedJob = { progress: [], yielded: 0, delays: [] };
  return {
    recorded,
    setProgress(_id, _attempt, percent, step) {
      recorded.progress.push([percent, step]);
      return Promise.resolve();
    },
    complete(_id, _attempt, output, assets) {
      recorded.completed = { output, assets };
      return Promise.resolve();
    },
    fail(_id, _attempt, error: JobError, message) {
      recorded.failed = { code: error.code, retryable: error.retryable, message };
      return Promise.resolve();
    },
    yieldJob(_id, _attempt, delaySeconds) {
      recorded.yielded++;
      recorded.delays.push(delaySeconds);
      return Promise.resolve();
    },
    beginAsset(_id, _attempt, draft) {
      recorded.pending ??= { id: crypto.randomUUID(), content: { ...draft.content }, ...draft };
      return Promise.resolve(structuredClone({ id: recorded.pending.id, content: recorded.pending.content }));
    },
    setAssetContent(_id, _attempt, content) {
      if (!recorded.pending) return Promise.reject(new Error("asset_not_found"));
      recorded.pending.content = { ...recorded.pending.content, ...structuredClone(content) };
      return Promise.resolve();
    },
  };
}
