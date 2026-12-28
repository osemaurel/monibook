import { ChevronDown, Compass, Globe, Megaphone, Search, Tag, TrendingUp, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { DropdownMenu } from "radix-ui";
import { CreditsButton } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Skeleton } from "@/components/ui/skeleton";
import { marketName } from "@/features/market/markets";
import { formatFcfaRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Niche, type ScoreReason, usePublishedNiches } from "./api";

function reason(niche: Niche, source: ScoreReason["source"]): ScoreReason | undefined {
  return niche.reasons.find((r) => r.source === source);
}

function Head({ icon: Icon, children, className }: { icon: typeof Compass; children: ReactNode; className?: string }) {
  return (
    <th className={cn("h-9 bg-muted px-3 text-left align-middle font-medium whitespace-nowrap text-muted-foreground", className)}>
      <span className="inline-flex items-center gap-1.5">
        <Icon className="size-4" aria-hidden />
        {children}
      </span>
    </th>
  );
}

function ScoreCell({ niche }: { niche: Niche }) {
  if (niche.score === null) return <span className="text-body text-muted-foreground">À analyser</span>;
  return (
    <span className="flex flex-col gap-1.5">
      <span className="text-body font-semibold tabular-nums">{niche.score}<span className="font-normal text-muted-foreground">/100</span></span>
      <span className="h-1 w-20 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${niche.score}%` }} />
      </span>
      {niche.demo && <span className="text-micro text-muted-foreground">Démonstration</span>}
    </span>
  );
}

function ReasonCell({ value }: { value: ScoreReason | undefined }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-col gap-1">
      <span className={cn("text-body font-semibold tabular-nums", value.points === null && "font-normal text-muted-foreground")}>
        {value.points === null ? "À analyser" : `${value.points}/50`}
      </span>
      <span className="line-clamp-2 text-muted-foreground">{value.text}</span>
    </span>
  );
}

function KeywordChips({ keywords }: { keywords: string[] }) {
  const shown = keywords.slice(0, 2);
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((k) => (
        <span key={k} className="inline-flex h-6 max-w-40 items-center gap-1 rounded-full border bg-card px-2.5 text-caption">
          <Tag className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{k}</span>
        </span>
      ))}
      {keywords.length > shown.length && (
        <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-caption text-muted-foreground">
          +{keywords.length - shown.length}
        </span>
      )}
    </span>
  );
}

/** A niche on phones: the table row becomes a card. */
function NicheCard({ niche }: { niche: Niche }) {
  const price = formatFcfaRange(niche.priceMin, niche.priceMax);
  const ads = reason(niche, "ads");
  const trends = reason(niche, "trends");
  return (
    <Link to={`/niches/${niche.id}`} className="flex flex-col gap-2 rounded-card border bg-card shadow-card p-3 shadow-affordance-bordered">
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <span className="inline-flex h-6 items-center gap-1 rounded-lg border bg-card px-2 text-caption">
          <Globe className="size-3.5 text-muted-foreground" aria-hidden /> {marketName(niche.market)}
        </span>
        <span className="inline-flex h-6 items-center rounded-lg border bg-card px-2 text-caption font-semibold tabular-nums">
          {niche.score === null ? "À analyser" : `${niche.score}/100`}
        </span>
        {niche.demo && <span className="inline-flex h-6 items-center rounded-lg border bg-card px-2 text-caption text-muted-foreground">Démonstration</span>}
      </div>
      <div className="flex min-h-7 items-center gap-2 rounded-lg border border-border/60 p-1 text-caption">
        <span className="flex flex-1 items-center gap-1.5 px-1.5">
          <Megaphone className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="font-semibold">{ads?.points != null ? `${ads.points}/50` : "—"}</span>
        </span>
        <span className="w-px self-stretch bg-border/60" />
        <span className="flex flex-1 items-center gap-1.5 px-1.5">
          <TrendingUp className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="font-semibold">{trends?.points != null ? `${trends.points}/50` : "—"}</span>
        </span>
      </div>
      {niche.description && <p className="line-clamp-3 rounded-lg bg-muted p-3 text-caption">{niche.description}</p>}
      <span className="grid min-w-0">
        <span className="truncate text-body font-medium">{niche.name}</span>
        <span className="truncate text-caption text-muted-foreground">{price ?? niche.keywords.join(", ")}</span>
      </span>
    </Link>
  );
}

export function NichesPage() {
  const navigate = useNavigate();
  const niches = usePublishedNiches();
  const [market, setMarket] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const markets = [...new Set((niches.data ?? []).map((n) => n.market))].sort((a, b) =>
    marketName(a).localeCompare(marketName(b), "fr")
  );
  const q = query.trim().toLocaleLowerCase("fr");
  const shown = (niches.data ?? [])
    .filter((n) => !market || n.market === market)
    .filter((n) => !q || `${n.name} ${n.keywords.join(" ")}`.toLocaleLowerCase("fr").includes(q));

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background">
        <h1 className="sr-only">Niches</h1>
        <div className="relative flex items-center justify-center px-5 pt-4 max-sm:pt-2">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-card bg-card px-3 text-body font-semibold shadow-raised ring-1 ring-border">
            <Compass className="size-4 fill-brand text-background" aria-hidden /> Niches
          </span>
          <div className="absolute right-5 hidden md:block"><CreditsButton /></div>
        </div>
        <div className="flex justify-center px-5 py-3 max-sm:py-2">
          <label className="relative flex h-[34px] w-full max-w-md items-center gap-1 rounded-xl border bg-background shadow-card p-0.5 shadow-affordance-bordered">
            <span className="grid size-7 shrink-0 place-items-center text-muted-foreground">
              <Search className="size-4" aria-hidden />
            </span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher une niche ou un mot-clé…"
              aria-label="Rechercher une niche ou un mot-clé"
              className="h-7 min-w-0 flex-1 bg-transparent pr-3 text-base outline-none placeholder:text-muted-foreground md:text-body"
            />
          </label>
        </div>
      </header>

      <div className="flex flex-col gap-3 px-3 py-4 sm:px-5">
        {markets.length > 1 && (
          <div className="flex items-center gap-2">
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button
                  variant="secondary"
                  size="sm"
                  className={cn(market && "bg-brand-solid text-brand-solid-foreground hover:bg-brand-solid-hover")}
                >
                  <Globe data-icon="inline-start" />
                  {market ? marketName(market) : "Marché"}
                  <ChevronDown data-icon="inline-end" />
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" sideOffset={6} className="z-50 min-w-48 rounded-xl border bg-popover p-1 shadow-raised">
                  <DropdownMenu.Item
                    onSelect={() => setMarket(null)}
                    className="flex h-8 cursor-default items-center rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
                  >
                    Tous les marchés
                  </DropdownMenu.Item>
                  {markets.map((code) => (
                    <DropdownMenu.Item
                      key={code}
                      onSelect={() => setMarket(code)}
                      className="flex h-8 cursor-default items-center rounded-md px-2 text-body outline-none data-highlighted:bg-ghost-hover"
                    >
                      {marketName(code)}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <span className="text-caption text-muted-foreground">
              {shown.length} {shown.length > 1 ? "niches" : "niche"} · score sur les publicités qui durent et les recherches du pays
            </span>
          </div>
        )}

        {niches.isPending && <Skeleton className="h-64 w-full rounded-xl" />}
        {niches.isError && <p className="text-body text-destructive">Les niches n'ont pas pu être chargées. Vérifiez votre connexion.</p>}
        {niches.data?.length === 0 && (
          <EmptyState image={ILLUSTRATIONS.niches}>Aucune niche n'est publiée pour le moment.</EmptyState>
        )}

        {shown.length > 0 && (
          <>
            <div className="hidden max-w-full overflow-x-auto rounded-xl border bg-card shadow-card md:block [scrollbar-width:thin]">
              <table className="w-full min-w-[1100px] text-caption tabular-nums">
                <caption className="sr-only">Niches publiées</caption>
                <thead className="[&_tr]:border-b">
                  <tr>
                    <Head icon={Compass} className="sticky left-0 z-10 w-[248px] border-r">Niche</Head>
                    <Head icon={TrendingUp} className="w-[130px]">Score</Head>
                    <Head icon={Megaphone}>Publicités du marché</Head>
                    <Head icon={Search}>Tendances de recherche</Head>
                    <Head icon={Tag} className="w-[230px]">Mots-clés</Head>
                    <Head icon={Users} className="w-[220px]">Public visé</Head>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child]:border-0">
                  {shown.map((niche) => {
                    const price = formatFcfaRange(niche.priceMin, niche.priceMax);
                    return (
                      <tr
                        key={niche.id}
                        onClick={() => navigate(`/niches/${niche.id}`)}
                        className="group/row cursor-pointer border-b transition-colors hover:bg-muted/40"
                      >
                        <td className="sticky left-0 z-10 border-r bg-background px-3 py-3 align-top group-hover/row:bg-muted/40">
                          <Link to={`/niches/${niche.id}`} className="flex flex-col gap-0.5" onClick={(event) => event.stopPropagation()}>
                            <span className="text-body font-semibold">{niche.name}</span>
                            <span className="text-muted-foreground">{marketName(niche.market)}</span>
                            {price && <span className="text-muted-foreground">{price}</span>}
                          </Link>
                        </td>
                        <td className="px-3 py-3 align-top"><ScoreCell niche={niche} /></td>
                        <td className="px-3 py-3 align-top"><ReasonCell value={reason(niche, "ads")} /></td>
                        <td className="px-3 py-3 align-top"><ReasonCell value={reason(niche, "trends")} /></td>
                        <td className="px-3 py-3 align-top"><KeywordChips keywords={niche.keywords} /></td>
                        <td className="px-3 py-3 align-top">
                          <span className="line-clamp-3 text-muted-foreground">{niche.audience ?? "—"}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
              {shown.map((niche) => <NicheCard key={niche.id} niche={niche} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
