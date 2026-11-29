import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsAdmin } from "./api";
import { NichesPanel } from "./niches-panel";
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

const TABS = ["veille", "niches"] as const;

export function AdminPage() {
  return (
    <RequireAdmin>
      <AdminScreens />
    </RequireAdmin>
  );
}

function AdminScreens() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t === params.get("onglet")) ?? "veille";

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold">Administration</h1>
        <p className="text-sm text-muted-foreground">Veille concurrentielle et catalogue de niches.</p>
      </div>
      <Tabs value={tab} onValueChange={(value) => setParams({ onglet: value }, { replace: true })} className="gap-4">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="veille">Veille</TabsTrigger>
          <TabsTrigger value="niches">Niches</TabsTrigger>
        </TabsList>
        <TabsContent value="veille"><WatchPanel /></TabsContent>
        <TabsContent value="niches"><NichesPanel /></TabsContent>
      </Tabs>
    </div>
  );
}
