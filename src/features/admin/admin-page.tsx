import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsAdmin } from "./api";
import { MonitoringPanel } from "./monitoring-panel";
import { NichesPanel } from "./niches-panel";
import { OffersPanel } from "./offers-panel";
import { ServicesPanel } from "./services-panel";
import { SupportPanel } from "./support-panel";
import { UsersPanel } from "./users-panel";
import { WatchPanel } from "./watch-panel";

/** The admin screens exist only for admins; the database refuses everyone else anyway. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const isAdmin = useIsAdmin();
  if (isAdmin.isPending) return <Skeleton className="h-48 w-full" />;
  if (!isAdmin.data) {
    return (
      <div className="flex flex-col gap-2">
        <p>Cette page n'existe pas.</p>
        <Link to="/" className="text-sm underline underline-offset-4">Retour au tableau de bord</Link>
      </div>
    );
  }
  return children;
}

const TABS = [
  { id: "supervision", label: "Supervision", Panel: MonitoringPanel },
  { id: "utilisateurs", label: "Utilisateurs", Panel: UsersPanel },
  { id: "support", label: "Support", Panel: SupportPanel },
  { id: "offres", label: "Offres et barème", Panel: OffersPanel },
  { id: "services", label: "Services", Panel: ServicesPanel },
  { id: "veille", label: "Veille", Panel: WatchPanel },
  { id: "niches", label: "Niches", Panel: NichesPanel },
] as const;

export function AdminPage() {
  return (
    <RequireAdmin>
      <AdminScreens />
    </RequireAdmin>
  );
}

function AdminScreens() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("onglet"))?.id ?? "supervision";

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-stat font-semibold">Administration</h1>
        <p className="text-sm text-muted-foreground">
          Supervision, membres, support, offres, services, veille concurrentielle et niches. Chaque modification est
          journalisée.
        </p>
      </div>
      <Tabs value={tab} onValueChange={(value) => setParams({ onglet: value }, { replace: true })} className="gap-4">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
          <TabsList className="w-max">
            {TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
          </TabsList>
        </div>
        {TABS.map(({ id, Panel }) => (
          <TabsContent key={id} value={id}>{tab === id && <Panel />}</TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
