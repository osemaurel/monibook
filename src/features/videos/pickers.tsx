import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { CreatorMedia, StockVoice } from "./api";
import { VIDEO_FORMATS, type VideoFormat } from "./config";

/** "none", "stock:<id>" or "clone:<uuid>". */
export type VoiceValue = string;

export function voiceInput(value: VoiceValue): { kind: "stock" | "clone"; id: string } | null {
  if (value === "none") return null;
  const [kind, id] = value.split(":");
  return { kind: kind as "stock" | "clone", id };
}

export function Choice({ selected, onSelect, children, className }: {
  selected: boolean;
  onSelect(): void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn("flex flex-col gap-1 rounded-lg border p-3 text-left", selected && "border-foreground bg-muted/50", className)}
    >
      {children}
    </button>
  );
}

export function FormatPicker({ value, onChange }: { value: VideoFormat; onChange(value: VideoFormat): void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Format</legend>
      <div role="radiogroup" aria-label="Format" className="grid grid-cols-2 gap-2">
        {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((format) => (
          <Choice key={format} selected={value === format} onSelect={() => onChange(format)} className="flex-row items-center gap-3">
            <span
              aria-hidden
              className={cn("shrink-0 rounded-sm border-2 border-current", format === "9:16" ? "h-9 w-5" : "h-5 w-9")}
            />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{VIDEO_FORMATS[format].label} · {format}</span>
              <span className="text-xs text-muted-foreground">{VIDEO_FORMATS[format].use}</span>
            </span>
          </Choice>
        ))}
      </div>
    </fieldset>
  );
}

const GENDER = { female: "féminine", male: "masculine" } as const;

export function VoicePicker({ value, onChange, voices, clones, allowNone }: {
  value: VoiceValue;
  onChange(value: VoiceValue): void;
  voices: StockVoice[];
  clones: CreatorMedia[];
  allowNone: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Voix off</legend>
      <div role="radiogroup" aria-label="Voix off" className="grid grid-cols-2 gap-2">
        {allowNone && (
          <Choice selected={value === "none"} onSelect={() => onChange("none")}>
            <span className="text-sm font-medium">Sans voix</span>
            <span className="text-xs text-muted-foreground">Texte animé et musique</span>
          </Choice>
        )}
        {clones.map((clone) => (
          <Choice key={clone.id} selected={value === `clone:${clone.id}`} onSelect={() => onChange(`clone:${clone.id}`)}>
            <span className="text-sm font-medium">{clone.name}</span>
            <span className="text-xs text-muted-foreground">Votre voix clonée</span>
          </Choice>
        ))}
        {voices.map((voice) => (
          <Choice key={voice.id} selected={value === `stock:${voice.id}`} onSelect={() => onChange(`stock:${voice.id}`)}>
            <span className="text-sm font-medium">
              {voice.name} <span className="font-normal text-muted-foreground">· {voice.language.toUpperCase()}</span>
            </span>
            <span className="text-xs text-muted-foreground">{voice.description || `Voix ${GENDER[voice.gender]}`}</span>
          </Choice>
        ))}
      </div>
    </fieldset>
  );
}
