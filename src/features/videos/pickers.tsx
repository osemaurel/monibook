import { Check } from "lucide-react";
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

/** A choice among options, with the look of the creation screens' option cards. */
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
      className={cn(
        "relative flex flex-col gap-1 rounded-xl border bg-card shadow-card p-3 pr-8 text-left transition-[border-color,box-shadow] hover:border-foreground/35 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
        selected && "border-brand ring-1 ring-brand",
        className,
      )}
    >
      {children}
      <span
        className={cn(
          "absolute top-3 right-3 grid size-4 place-items-center rounded-full border bg-background text-white",
          selected && "border-brand bg-brand",
        )}
        aria-hidden
      >
        {selected && <Check className="size-2.5" strokeWidth={3} />}
      </span>
    </button>
  );
}

export function FormatPicker({ value, onChange }: { value: VideoFormat; onChange(value: VideoFormat): void }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <legend className="float-left mb-1 w-full text-body text-muted-foreground">Format</legend>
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
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-card border bg-card shadow-card p-3">
      <legend className="float-left mb-1 w-full text-body text-muted-foreground">Voix off</legend>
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
