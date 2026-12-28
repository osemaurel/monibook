import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { functionError } from "@/features/jobs/use-jobs";
import { supabase } from "@/lib/supabase";

// Dictation: the creator speaks instead of typing. The browser records a short message, the
// dictation Edge Function turns it into text, and the text joins the field, still editable. Nothing
// is kept. The microphone is offered only where it works: a browser that records sound, and a
// transcription service that is connected.

export const MAX_DICTATION_SECONDS = 120;
const MIN_DICTATION_MS = 700;

/** Recording formats, best first; the browser takes the first it supports. */
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const EXTENSIONS: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg" };

/** Whether this browser can record sound (some in-app browsers cannot). */
export function canRecord(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.MediaRecorder === "function"
  );
}

function recordingType(): string | undefined {
  return RECORDING_TYPES.find((type) => window.MediaRecorder.isTypeSupported?.(type));
}

/** Whether to show the microphone: asked once, then kept for the visit. */
export function useDictationAvailable(): boolean {
  const recordable = canRecord();
  const query = useQuery({
    queryKey: ["dictation", "availability"],
    enabled: recordable,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<{ available: boolean }>("dictation", {
        body: { action: "status" },
      });
      if (error) throw error;
      return data?.available === true;
    },
  });
  return recordable && query.data === true;
}

export type DictationState =
  | { status: "idle" }
  | { status: "recording"; seconds: number }
  | { status: "sending" }
  | { status: "error"; message: string };

function microphoneError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Autorisez le micro dans votre navigateur pour dicter, ou écrivez votre réponse.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Aucun micro n'a été trouvé sur cet appareil.";
  if (name === "NotReadableError") return "Le micro est déjà utilisé par une autre application. Fermez-la, puis réessayez.";
  return "Le micro n'a pas pu démarrer. Vous pouvez écrire votre réponse.";
}

/**
 * Records while the creator speaks, then hands over the text. `start` asks for the microphone the first
 * time; `stop` ends the message and sends it; leaving the screen drops a message being recorded.
 */
export function useDictation({ language, onText }: { language: "fr" | "en"; onText(text: string): void }) {
  const [state, setState] = useState<DictationState>({ status: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const ticker = useRef<number | undefined>(undefined);
  const dropped = useRef(false);
  const latest = useRef({ language, onText });
  latest.current = { language, onText };

  function release() {
    window.clearInterval(ticker.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  useEffect(
    () => () => {
      dropped.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
    },
    [],
  );

  async function send(blob: Blob) {
    const type = blob.type.split(";")[0] || "audio/webm";
    const form = new FormData();
    form.append("audio", blob, `dictee.${EXTENSIONS[type] ?? "webm"}`);
    form.append("language", latest.current.language);
    setState({ status: "sending" });
    const { data, error } = await supabase.functions.invoke<{ text: string }>("dictation", { body: form });
    if (dropped.current) return;
    if (error || typeof data?.text !== "string") {
      setState({ status: "error", message: (await functionError(error)).message });
      return;
    }
    latest.current.onText(data.text);
    setState({ status: "idle" });
  }

  function finish(active: MediaRecorder) {
    release();
    recorder.current = null;
    if (dropped.current) return;
    const blob = new Blob(chunks.current, { type: active.mimeType || chunks.current[0]?.type || "audio/webm" });
    chunks.current = [];
    if (Date.now() - startedAt.current < MIN_DICTATION_MS || blob.size === 0) {
      setState({ status: "error", message: "Message trop court : touchez le micro, parlez, puis touchez à nouveau pour terminer." });
      return;
    }
    void send(blob);
  }

  function stop() {
    window.clearInterval(ticker.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function start() {
    if (state.status === "recording" || state.status === "sending") return;
    dropped.current = false;
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      setState({ status: "error", message: microphoneError(error) });
      return;
    }
    if (dropped.current) {
      media.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.current = media;
    let active: MediaRecorder;
    try {
      const mimeType = recordingType();
      active = new MediaRecorder(media, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    } catch {
      release();
      setState({ status: "error", message: "Ce navigateur ne permet pas d'enregistrer. Vous pouvez écrire votre réponse." });
      return;
    }
    chunks.current = [];
    active.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data);
    };
    active.onstop = () => finish(active);
    recorder.current = active;
    active.start(1000);
    startedAt.current = Date.now();
    setState({ status: "recording", seconds: 0 });
    ticker.current = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt.current) / 1000);
      // Two minutes at most: the message is then sent as it is.
      if (seconds >= MAX_DICTATION_SECONDS) stop();
      else setState((current) => (current.status === "recording" && current.seconds === seconds ? current : { status: "recording", seconds }));
    }, 250);
  }

  return {
    state,
    start: () => void start(),
    stop,
    clearError: () => setState((current) => (current.status === "error" ? { status: "idle" } : current)),
  };
}
