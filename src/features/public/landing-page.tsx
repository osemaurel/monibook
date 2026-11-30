import { BookOpen, Clapperboard, Compass, Image, PenLine, Search } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { type ModuleKey, useModuleSwitches, useOffers } from "@/features/settings/public-settings";
import { formatCredits, formatFcfa } from "@/lib/format";
import { PublicFooter, PublicHeader, usePageMeta } from "./public-layout";

const FEATURES: { module: ModuleKey; icon: typeof BookOpen; title: string; text: string }[] = [
  {
    module: "niches",
    icon: Compass,
    title: "Trouvez votre niche",
    text: "Un catalogue de niches évaluées sur la demande, la concurrence et les tendances de recherche, avec les raisons de chaque score.",
  },
  {
    module: "ebook",
    icon: BookOpen,
    title: "Votre ebook complet en PDF",
    text: "Titre, résumé, plan, chapitres rédigés, couverture et mise en page soignée. Vous relisez et modifiez chaque étape.",
  },
  {
    module: "visuals",
    icon: Image,
    title: "Vos visuels publicitaires",
    text: "Des lots de 4 visuels au format carré ou vertical, pour Facebook, Instagram, TikTok et les statuts WhatsApp.",
  },
  {
    module: "videos",
    icon: Clapperboard,
    title: "Vos vidéos",
    text: "Motion design avec musique et voix off, ou présentateur face caméra, en 9:16 ou 16:9. Téléchargées en HD, sans filigrane.",
  },
  {
    module: "copy",
    icon: PenLine,
    title: "Vos textes de vente",
    text: "Accroches, publicités, page de vente, e-mails de lancement, description et légendes, chacun en plusieurs angles.",
  },
  {
    module: "competition",
    icon: Search,
    title: "L'analyse de vos concurrents",
    text: "Collez le lien d'une publicité : angle, promesse, forces, faiblesses et les angles qu'elle n'exploite pas.",
  },
];

const STEPS = [
  { title: "Créez un projet", text: "Votre produit, votre public et votre offre. Tout ce que vous créez s'y range." },
  {
    title: "Générez",
    text: "Chaque action affiche son coût en crédits avant le lancement. Si une génération échoue, vos crédits vous sont rendus.",
  },
  {
    title: "Téléchargez et vendez",
    text: "Vos fichiers restent dans votre espace, même si vous fermez la page pendant la génération.",
  },
];

/** The home page for visitors who are not signed in. Text only: it loads fast on a slow connection. */
export function LandingPage() {
  usePageMeta("Monibook · Créez et vendez vos produits digitaux");
  const switches = useModuleSwitches();
  const offers = useOffers();
  const features = FEATURES.filter((f) => switches[f.module]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-4 py-10">
        <section className="flex flex-col gap-4">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
            Créez et vendez vos produits digitaux, de l'idée à la publicité.
          </h1>
          <p className="text-lg text-muted-foreground">
            Monibook vous accompagne de bout en bout : une niche, un ebook complet en PDF, vos visuels, vos vidéos et
            vos textes de vente, réunis dans un même projet.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg"><Link to="/inscription">Créer mon compte</Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/tarifs">Voir les tarifs</Link></Button>
          </div>
        </section>

        <section className="flex flex-col gap-4" aria-labelledby="features">
          <h2 id="features" className="text-xl font-semibold">Ce que vous produisez</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {features.map(({ module, icon: Icon, title, text }) => (
              <li key={module} className="flex flex-col gap-2 rounded-lg border p-4">
                <Icon className="size-5 text-muted-foreground" aria-hidden />
                <h3 className="font-medium">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-4" aria-labelledby="steps">
          <h2 id="steps" className="text-xl font-semibold">Comment ça marche</h2>
          <ol className="flex flex-col gap-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium">{i + 1}</span>
                <div>
                  <h3 className="font-medium">{step.title}</h3>
                  <p className="text-sm text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {offers.data && (
          <section className="flex flex-col gap-3 rounded-lg border p-5" aria-labelledby="price">
            <h2 id="price" className="text-xl font-semibold">Un accès, sans abonnement</h2>
            <p>
              {formatFcfa(offers.data.access.price_fcfa)} une seule fois
              {offers.data.access.credits > 0 && `, avec ${formatCredits(offers.data.access.credits)} pour démarrer`}.
              Vous rechargez vos crédits quand vous en avez besoin.
            </p>
            <Button asChild variant="outline" className="self-start"><Link to="/tarifs">Détail des tarifs</Link></Button>
          </section>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
