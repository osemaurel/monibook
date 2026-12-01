import { Activity, ArrowLeft, Coins, Compass, MessagesSquare, Plug, Radar, SearchX, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { PageIntro, StatusScreen } from "@/components/creation-kit";
import { Button } from "@/components/ui/button";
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
  if (isAdmin.isPending) return <Skeleton className="h-48 w-full rounded-card" />;
  if (!isAdmin.data) {
    return (
      <StatusScreen
        icon={SearchX}
        title="Cette page n'existe pas."
        action={
          <Button asChild variant="secondary" size="sm">
            <Link to="/"><ArrowLeft data-icon="inline-start" /> Retour à l'accueil</Link>
          </Button>
        }
      />
    );
  }
  return children;
}

const TABS = [
  { id: "supervision", label: "Supervision", icon: Activity, Panel: MonitoringPanel },
  { id: "utilisateurs", label: "Utilisateurs", icon: Users, Panel: UsersPanel },
  { id: "support", label: "Support", icon: MessagesSquare, Panel: SupportPanel },
  { id: "offres", label: "Offres et barème", icon: Coins, Panel: OffersPanel },
  { id: "services", label: "Services", icon: Plug, Panel: ServicesPanel },
  { id: "veille", label: "Veille", icon: Radar, Panel: WatchPanel },
  { id: "niches", label: "Niches", icon: Compass, Panel: NichesPanel },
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
      <PageIntro
        title="Administration"
        description="Supervision, membres, support, offres, services, veille concurrentielle et niches. Chaque modification est journalisée."
      />
      <Tabs value={tab} onValueChange={(value) => setParams({ onglet: value }, { replace: true })} className="gap-4">
        <div className="-mx-4 overflow-x-auto border-b px-4 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10">
          <TabsList variant="line" className="w-max border-b-0">
            {TABS.map(({ id, label, icon: Icon }) => (
              <TabsTrigger key={id} value={id}><Icon />{label}</TabsTrigger>
            ))}
          </TabsList>
        </div>
        {TABS.map(({ id, Panel }) => (
          <TabsContent key={id} value={id}>{tab === id && <Panel />}</TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
