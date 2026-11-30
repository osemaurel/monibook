import { useEffect } from "react";
import { Link, Outlet } from "react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { useLegal } from "@/features/settings/public-settings";

export const LEGAL_LINKS = [
  { to: "/tarifs", label: "Tarifs" },
  { to: "/cgv", label: "Conditions générales de vente" },
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/confidentialite", label: "Confidentialité" },
];

const DEFAULT_DESCRIPTION =
  "Monibook, la suite de création de produits digitaux : trouvez une niche, générez votre ebook en PDF, vos visuels publicitaires, vos vidéos et vos textes de vente.";

/** Title and description of a public page, for browsers and search engines. */
export function usePageMeta(title: string, description = DEFAULT_DESCRIPTION) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    return () => {
      document.title = "Monibook";
      document.querySelector('meta[name="description"]')?.setAttribute("content", DEFAULT_DESCRIPTION);
    };
  }, [title, description]);
}

export function PublicHeader() {
  const { session } = useAuth();
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
        <Link to="/" className="font-semibold tracking-tight">Monibook</Link>
        <Link to="/tarifs" className="ml-4 hidden text-sm text-muted-foreground sm:inline">Tarifs</Link>
        <div className="ml-auto flex items-center gap-2">
          {session
            ? <Button asChild size="sm"><Link to="/">Mon espace</Link></Button>
            : (
              <>
                <Button asChild variant="ghost" size="sm"><Link to="/connexion">Se connecter</Link></Button>
                <Button asChild size="sm"><Link to="/inscription">Créer un compte</Link></Button>
              </>
            )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  const legal = useLegal();
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground">
        <nav aria-label="Informations" className="flex flex-wrap gap-x-4 gap-y-2">
          {LEGAL_LINKS.map(({ to, label }) => (
            <Link key={to} to={to} className="underline-offset-4 hover:underline">{label}</Link>
          ))}
        </nav>
        <p>
          © {new Date().getFullYear()} {legal.data?.company ?? "Monibook"}
          {legal.data?.email && (
            <>
              {" · "}
              <a href={`mailto:${legal.data.email}`} className="underline-offset-4 hover:underline">{legal.data.email}</a>
            </>
          )}
        </p>
      </div>
    </footer>
  );
}

/** Pages anyone can read, signed in or not. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
