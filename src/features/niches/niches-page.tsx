import { useState } from "react";
import { Link } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { marketName } from "@/features/market/markets";
import { formatFcfaRange } from "@/lib/format";
import { type Niche, usePublishedNiches } from "./api";
import { ScoreBadge, ScoreReasons } from "./score";

const ALL = "all";

function NicheCard({ niche }: { niche: Niche }) {
  const price = formatFcfaRange(niche.priceMin, niche.priceMax);
  return (
    <Link to={`/niches/${niche.id}`} className="flex flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-medium">{niche.name}</h2>
          <p className="text-xs text-muted-foreground">
            {marketName(niche.market)}
            {price && ` · ${price}`}
          </p>
        </div>
        <ScoreBadge niche={niche} className="shrink-0" />
      </div>
      {niche.description && <p className="line-clamp-2 text-sm">{niche.description}</p>}
      <ScoreReasons niche={niche} compact />
    </Link>
  );
}

export function NichesPage() {
  const niches = usePublishedNiches();
  const [market, setMarket] = useState(ALL);
  const markets = [...new Set((niches.data ?? []).map((n) => n.market))].sort((a, b) =>
    marketName(a).localeCompare(marketName(b), "fr")
  );
  const shown = (niches.data ?? []).filter((n) => market === ALL || n.market === market);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold">Niches</h1>
        <p className="text-sm text-muted-foreground">
          Des marchés choisis par l'équipe Monibook, mesurés sur les publicités qui durent et sur les recherches du
          pays visé. Chaque score est accompagné de ses raisons.
        </p>
      </div>

      {markets.length > 1 && (
        <Select value={market} onValueChange={setMarket}>
          <SelectTrigger className="w-full sm:w-64" aria-label="Marché"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Tous les marchés</SelectItem>
            {markets.map((code) => <SelectItem key={code} value={code}>{marketName(code)}</SelectItem>)}
          </SelectContent>
        </Select>
      )}

      {niches.isPending && <Skeleton className="h-40 w-full" />}
      {niches.isError && <p className="text-sm text-destructive">Les niches n'ont pas pu être chargées. Vérifiez votre connexion.</p>}
      {niches.data?.length === 0 && (
        <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">Aucune niche n'est publiée pour le moment.</p>
      )}
      <div className="flex flex-col gap-3">
        {shown.map((niche) => <NicheCard key={niche.id} niche={niche} />)}
      </div>
    </div>
  );
}
