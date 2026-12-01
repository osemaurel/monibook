import { useEffect } from "react";
import { Link, Outlet } from "react-router";
import { BrandLogo } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { useLegal } from "@/features/settings/public-settings";
import { cn } from "@/lib/utils";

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

/** The public header: logo, links, then sign-in and sign-up. Dark over the landing hero, light elsewhere. */
export function PublicHeader({ dark = false }: { dark?: boolean }) {
  const { session } = useAuth();
  return (
    <header className={cn(dark ? "dark bg-canvas text-foreground" : "border-b bg-background")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link to="/" aria-label="Monibook, accueil"><BrandLogo className="text-[17px]" /></Link>
        <nav aria-label="Pages" className="ml-6 hidden items-center gap-5 text-body text-muted-foreground md:flex">
          <Link to="/#fonctionnalites" className="hover:text-foreground">Fonctionnalités</Link>
          <Link to="/#etapes" className="hover:text-foreground">Comment ça marche</Link>
          <Link to="/tarifs" className="hover:text-foreground">Tarifs</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {session
            ? <Button asChild size="sm"><Link to="/">Mon espace</Link></Button>
            : (
              <>
                <Button asChild variant="secondary" size="sm"><Link to="/connexion">Se connecter</Link></Button>
                <Button asChild size="sm"><Link to="/inscription">Créer un compte</Link></Button>
              </>
            )}
        </div>
      </div>
    </header>
  );
}

/** The public footer, dark: logo and promise, then the useful links. */
export function PublicFooter() {
  const legal = useLegal();
  return (
    <footer className="dark bg-canvas text-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:justify-between">
        <div className="flex max-w-xs flex-col gap-3">
          <BrandLogo className="text-[17px]" />
          <p className="text-body text-muted-foreground">
            La suite de création de produits digitaux : niche, ebook, visuels, vidéos et textes de vente.
          </p>
        </div>
        <nav aria-label="Informations" className="flex flex-col gap-2 text-body">
          <p className="section-label mb-1">Informations</p>
          {LEGAL_LINKS.map(({ to, label }) => (
            <Link key={to} to={to} className="text-muted-foreground hover:text-foreground">{label}</Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-6xl border-t px-4 py-5 text-caption text-muted-foreground sm:px-6">
        © {new Date().getFullYear()} {legal.data?.company ?? "Monibook"}
        {legal.data?.email && (
          <>
            {" · "}
            <a href={`mailto:${legal.data.email}`} className="hover:text-foreground">{legal.data.email}</a>
          </>
        )}
      </div>
    </footer>
  );
}

/** Pages anyone can read, signed in or not. */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PublicHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}
