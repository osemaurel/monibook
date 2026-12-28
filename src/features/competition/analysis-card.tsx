import { ChevronDown, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { deliveryPeriod, deliveryStatus } from "@/features/market/ads";
import { formatDateTime } from "@/lib/format";
import { useSignedUrl } from "@/lib/storage";
import type { Analysis } from "./api";
import { REPORT_LIST_SECTIONS, REPORT_TEXT_SECTIONS } from "./config";

const SOURCE_LABELS: Record<Analysis["sourceKind"], string> = {
  link: "Lien collé",
  upload: "Capture déposée",
  stored: "Publicité de la niche",
};

function Creative({ analysis, className }: { analysis: Analysis; className: string }) {
  const url = useSignedUrl(analysis.creative?.path, analysis.creative?.bucket);
  if (!analysis.creative) return null;
  return (
    <div className={className}>
      {url.data && <img src={url.data} alt="Créative analysée" loading="lazy" className="size-full object-cover" />}
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc pl-5">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

/** One saved report: the ad as we know it, then each part of the analysis. */
export function AnalysisCard({ analysis, open = false }: { analysis: Analysis; open?: boolean }) {
  const { report } = analysis;
  return (
    <details open={open} className="group rounded-card border bg-card shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
        <Creative analysis={analysis} className="size-14 shrink-0 overflow-hidden rounded-md border bg-muted" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-body font-semibold">{analysis.advertiser ?? "Publicité analysée"}</p>
          <p className="text-xs text-muted-foreground">
            {SOURCE_LABELS[analysis.sourceKind]} · {formatDateTime(analysis.createdAt)}
          </p>
        </div>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <div className="flex flex-col gap-4 border-t p-3 text-body">
        <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-xs">
          <p>{deliveryPeriod(analysis)}</p>
          <p className="text-muted-foreground">{deliveryStatus(analysis)}</p>
          {analysis.sourceUrl && (
            <a
              href={analysis.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-1 underline underline-offset-4"
            >
              Voir la publicité <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </div>

        {REPORT_TEXT_SECTIONS.map(({ key, label }) => (
          <section key={key} className="flex flex-col gap-1">
            <h4 className="section-label">{label}</h4>
            <p className="text-muted-foreground">{report[key]}</p>
          </section>
        ))}
        <div className="grid gap-4 sm:grid-cols-2">
          {REPORT_LIST_SECTIONS.map(({ key, label }) => (
            <section key={key} className="flex flex-col gap-1">
              <h4 className="section-label">{label}</h4>
              <div className="text-muted-foreground"><List items={report[key]} /></div>
            </section>
          ))}
        </div>
        <section className="flex flex-col gap-1">
          <h4 className="section-label">Vous positionner face à cet annonceur</h4>
          <p className="text-muted-foreground">{report.positioning}</p>
        </section>
        <section className="flex flex-col gap-1">
          <h4 className="section-label">Angles non exploités</h4>
          <div className="text-muted-foreground"><List items={report.untapped_angles} /></div>
        </section>
        {report.profitability_hypothesis && (
          <section className="flex flex-col gap-1 rounded-lg border border-dashed p-3">
            <h4 className="flex items-center gap-2 font-medium">
              Rentabilité <Badge variant="outline">Hypothèse</Badge>
            </h4>
            <p className="text-muted-foreground">{report.profitability_hypothesis}</p>
            <p className="text-xs text-muted-foreground">
              Déduite de la durée de diffusion uniquement : ni les dépenses ni les ventes de l'annonceur ne sont connues.
            </p>
          </section>
        )}
      </div>
    </details>
  );
}
