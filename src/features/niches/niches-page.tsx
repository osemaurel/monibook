import { Link, useNavigate, useSearchParams } from "react-router";
import { PageIntro } from "@/components/creation-kit";
import { FilterPills } from "@/components/filters";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Skeleton } from "@/components/ui/skeleton";
import { PRODUCT_TYPES } from "@/features/market/ads";
import { isMarketGroup, MARKET_GROUP_KEYS, MARKET_GROUPS, type MarketGroup } from "@/features/market/markets";
import { formatFcfaRange, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Niche, usePublishedNiches } from "./api";
import { scoreLevel, TONE_DOT } from "./score";

const MARKET_OPTIONS = [
  { value: null, label: "Tous les marchés" },
  ...MARKET_GROUP_KEYS.map((key) => ({ value: key, label: MARKET_GROUPS[key] })),
];

/** The indicators of a niche, as the list shows them; « — » while a figure is not measured yet. */
export function nicheFigures(niche: Niche) {
  const w = niche.watch;
  const trends = niche.signals?.trends;
  const change = trends?.status === "ok" ? trends.changePct : null;
  return {
    advertisers: w ? formatInteger(w.advertisers) : "—",
    durable: w ? formatInteger(w.durableAds) : "—",
    newAds: w ? formatInteger(w.newAds) : "—",
    searches: change === null ? "—" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} %`,
    searchesTone: change === null ? "" : change >= 10 ? "text-success" : change <= -10 ? "text-destructive" : "",
    price: formatFcfaRange(w?.priceMin ?? niche.priceMin, w?.priceMax ?? niche.priceMax) ?? "—",
    products: (w?.productTypes ?? []).slice(0, 2).map((p) => PRODUCT_TYPES[p.type]).join(" · "),
  };
}

function Score({ niche, className }: { niche: Niche; className?: string }) {
  if (niche.score === null) return <span className={cn("text-body text-muted-foreground", className)}>À analyser</span>;
  const level = scoreLevel(niche.score);
  return (
    <span className={cn("flex flex-col", className)}>
      <span className="text-body font-semibold tabular-nums">{niche.score}<span className="font-normal text-muted-foreground">/100</span></span>
      <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
        <span className={cn("size-1.5 rounded-full", TONE_DOT[level.tone])} aria-hidden />
        {level.label}
      </span>
    </span>
  );
}

function Head({ children, className }: { children: string; className?: string }) {
  return <th className={cn("h-10 px-3 text-left align-middle text-caption font-medium whitespace-nowrap text-muted-foreground", className)}>{children}</th>;
}

function NichesTable({ niches }: { niches: Niche[] }) {
  const navigate = useNavigate();
  return (
    <div className="hidden overflow-hidden rounded-card border bg-card shadow-card md:block">
      <table className="w-full text-body tabular-nums">
        <caption className="sr-only">Niches à fort potentiel</caption>
        <thead className="border-b bg-muted/50">
          <tr>
            <Head className="w-10 pl-4">#</Head>
            <Head>Niche</Head>
            <Head>Score</Head>
            <Head>Annonceurs actifs</Head>
            <Head>Publicités qui durent</Head>
            <Head>Nouvelles (30 j)</Head>
            <Head>Recherches (12 mois)</Head>
            <Head className="pr-4">Prix constatés</Head>
          </tr>
        </thead>
        <tbody>
          {niches.map((niche, index) => {
            const f = nicheFigures(niche);
            return (
              <tr
                key={niche.id}
                onClick={() => navigate(`/niches/${niche.id}`)}
                className="cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/40"
              >
                <td className="py-3 pl-4 align-top text-muted-foreground">{index + 1}</td>
                <td className="px-3 py-3 align-top">
                  <Link to={`/niches/${niche.id}`} onClick={(e) => e.stopPropagation()} className="flex flex-col">
                    <span className="font-semibold">{niche.name}</span>
                    <span className="text-caption text-muted-foreground">
                      {[niche.marketGroup ? MARKET_GROUPS[niche.marketGroup] : null, f.products].filter(Boolean).join(" · ")}
                      {niche.demo && " · Démonstration"}
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-3 align-top"><Score niche={niche} /></td>
                <td className="px-3 py-3 align-top">{f.advertisers}</td>
                <td className="px-3 py-3 align-top">{f.durable}</td>
                <td className="px-3 py-3 align-top">{f.newAds}</td>
                <td className={cn("px-3 py-3 align-top", f.searchesTone)}>{f.searches}</td>
                <td className="py-3 pr-4 pl-3 align-top whitespace-nowrap">{f.price}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className={cn("text-body font-semibold tabular-nums", className)}>{value}</span>
      <span className="truncate text-caption text-muted-foreground">{label}</span>
    </span>
  );
}

/** A niche on phones: the row becomes a card with its four figures. */
function NicheCard({ niche, rank }: { niche: Niche; rank: number }) {
  const navigate = useNavigate();
  const f = nicheFigures(niche);
  return (
    <button
      type="button"
      onClick={() => navigate(`/niches/${niche.id}`)}
      className="flex flex-col gap-3 rounded-card border bg-card p-4 text-left shadow-card"
    >
      <span className="flex items-start gap-3">
        <span className="w-5 shrink-0 pt-0.5 text-body text-muted-foreground tabular-nums">{rank}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body font-semibold">{niche.name}</span>
          <span className="truncate text-caption text-muted-foreground">
            {[niche.marketGroup ? MARKET_GROUPS[niche.marketGroup] : null, f.products].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Score niche={niche} className="shrink-0 items-end text-right" />
      </span>
      <span className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t pt-3 pl-8">
        <Figure label="annonceurs actifs" value={f.advertisers} />
        <Figure label="publicités qui durent" value={f.durable} />
        <Figure label="nouvelles en 30 j" value={f.newAds} />
        <Figure label="recherches sur 12 mois" value={f.searches} className={f.searchesTone} />
      </span>
      {f.price !== "—" && <span className="pl-8 text-caption text-muted-foreground">Prix constatés : {f.price}</span>}
    </button>
  );
}

export function NichesPage() {
  const [params, setParams] = useSearchParams();
  const market = isMarketGroup(params.get("marche")) ? (params.get("marche") as MarketGroup) : null;
  const niches = usePublishedNiches();
  const shown = (niches.data ?? []).filter((n) => !market || n.marketGroup === market);

  return (
    <div className="flex flex-col gap-5">
      <PageIntro
        title="Niches"
        description="Les niches à fort potentiel en ce moment, mesurées sur les publicités qui tournent et sur les recherches."
      />
      <FilterPills<MarketGroup>
        label="Marché"
        value={market}
        options={MARKET_OPTIONS}
        onChange={(value) => setParams(value ? { marche: value } : {}, { replace: true })}
      />

      {niches.isPending && <Skeleton className="h-72 w-full rounded-card" />}
      {niches.isError && <p className="text-body text-destructive">Les niches n'ont pas pu être chargées. Vérifiez votre connexion.</p>}
      {niches.data && shown.length === 0 && (
        <EmptyState image={ILLUSTRATIONS.niches}>
          {market ? `Aucune niche publiée pour le marché ${MARKET_GROUPS[market]}.` : "Aucune niche n'est publiée pour le moment."}
        </EmptyState>
      )}

      {shown.length > 0 && (
        <>
          <NichesTable niches={shown} />
          <div className="flex flex-col gap-3 md:hidden">
            {shown.map((niche, index) => <NicheCard key={niche.id} niche={niche} rank={index + 1} />)}
          </div>
        </>
      )}
    </div>
  );
}
