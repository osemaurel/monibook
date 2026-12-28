import { useSearchParams } from "react-router";
import { PageIntro } from "@/components/creation-kit";
import { FilterChip, FilterMenu, FilterPills } from "@/components/filters";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AD_KINDS, type AdKind, isDemoSource, useCurrentAdSource } from "@/features/market/ads";
import { MARKET_GROUP_KEYS, MARKET_GROUPS, type MarketGroup } from "@/features/market/markets";
import { formatInteger } from "@/lib/format";
import { AdTile } from "./ad-tile";
import {
  filtersFromParams,
  paramsFromFilters,
  useNicheName,
  useWatchAds,
  WATCH_FORMATS,
  WATCH_SORTS,
  type WatchFilters,
  type WatchFormat,
  type WatchSort,
} from "./api";

const MARKET_OPTIONS = [
  { value: null, label: "Tous les marchés" },
  ...MARKET_GROUP_KEYS.map((key) => ({ value: key, label: MARKET_GROUPS[key] })),
];
const KIND_OPTIONS = [
  { value: null, label: "Tout" },
  ...(Object.keys(AD_KINDS) as AdKind[]).map((key) => ({ value: key, label: AD_KINDS[key] })),
];
const FORMAT_OPTIONS = [
  { value: null, label: "Tous" },
  ...(Object.keys(WATCH_FORMATS) as WatchFormat[]).map((key) => ({ value: key, label: WATCH_FORMATS[key] })),
];
const SORT_OPTIONS = (Object.keys(WATCH_SORTS) as WatchSort[]).map((key) => ({ value: key, label: WATCH_SORTS[key] }));

function TileSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="aspect-square w-full rounded-xl" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function WatchPage() {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const source = useCurrentAdSource();
  const ads = useWatchAds(filters, source.isPending ? undefined : source.data ?? null);
  const nicheName = useNicheName(filters.nicheId);

  const update = (change: Partial<WatchFilters>) => setParams(paramsFromFilters({ ...filters, ...change }), { replace: true });
  const list = ads.data?.pages.flatMap((page) => page.ads) ?? [];
  const total = ads.data?.pages[0]?.total ?? 0;
  const filtered = filters.market || filters.kind || filters.format || filters.nicheId || filters.advertiser;
  const advertiserName = filters.advertiser ? list.find((ad) => ad.advertiserRef === filters.advertiser)?.advertiser : null;

  return (
    <div className="flex flex-col gap-5">
      <PageIntro
        title="Veille"
        description="Les publicités de produits digitaux et de SaaS qui tournent le plus en ce moment."
      />

      <div className="flex flex-col gap-3">
        <FilterPills<MarketGroup>
          label="Marché"
          value={filters.market}
          options={MARKET_OPTIONS}
          onChange={(market) => update({ market })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu<AdKind> label="Type" value={filters.kind} options={KIND_OPTIONS} onChange={(kind) => update({ kind })} />
          <FilterMenu<WatchFormat> label="Format" value={filters.format} options={FORMAT_OPTIONS} onChange={(format) => update({ format })} />
          <FilterMenu<WatchSort>
            label="Tri"
            value={filters.sort}
            options={SORT_OPTIONS}
            onChange={(sort) => update({ sort: sort ?? "durable" })}
          />
          {filters.nicheId && (
            <FilterChip removeLabel="Retirer le filtre de niche" onRemove={() => update({ nicheId: null })}>
              Niche : {nicheName.data ?? "…"}
            </FilterChip>
          )}
          {filters.advertiser && (
            <FilterChip removeLabel="Retirer le filtre d'annonceur" onRemove={() => update({ advertiser: null })}>
              Annonceur : {advertiserName ?? "…"}
            </FilterChip>
          )}
          {ads.data && (
            <span className="text-caption text-muted-foreground sm:ml-auto">
              {formatInteger(total)} {total > 1 ? "publicités" : "publicité"}
            </span>
          )}
        </div>
      </div>

      {isDemoSource(source.data) && (
        <p className="text-caption text-muted-foreground">
          Démonstration : ces publicités servent d'exemple et ne proviennent pas d'un vrai marché.
        </p>
      )}

      {(source.isPending || ads.isPending) && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => <TileSkeleton key={i} />)}
        </div>
      )}
      {ads.isError && <p className="text-body text-destructive">Les publicités n'ont pas pu être chargées. Vérifiez votre connexion.</p>}

      {ads.data && list.length === 0 && (
        <EmptyState
          image={ILLUSTRATIONS.competition}
          action={filtered ? <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>Retirer les filtres</Button> : undefined}
        >
          {filtered
            ? "Aucune publicité ne correspond à ces filtres."
            : "Aucune publicité pour le moment. La veille se remplit à chaque collecte."}
        </EmptyState>
      )}

      {list.length > 0 && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {list.map((ad) => <AdTile key={ad.id} ad={ad} />)}
        </div>
      )}

      {ads.hasNextPage && (
        <Button variant="secondary" className="self-center" disabled={ads.isFetchingNextPage} onClick={() => ads.fetchNextPage()}>
          {ads.isFetchingNextPage ? "Chargement…" : "Afficher plus"}
        </Button>
      )}
    </div>
  );
}
