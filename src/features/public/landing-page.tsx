import { ChevronRight, Clapperboard, Compass, FileText, Image, PenLine, Search } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { type ModuleKey, useModuleSwitches, useOffers } from "@/features/settings/public-settings";
import { formatCredits, formatFcfa } from "@/lib/format";
import { PublicFooter, PublicHeader, usePageMeta } from "./public-layout";

const FEATURES: { module: ModuleKey; icon: typeof FileText; title: string; text: string }[] = [
  {
    module: "niches",
    icon: Compass,
    title: "Trouvez votre niche",
    text: "Un catalogue de niches évaluées sur la demande, la concurrence et les tendances de recherche, avec les raisons de chaque score.",
  },
  {
    module: "ebook",
    icon: FileText,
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

/** A small bracketed label above a section title, as on the reference site. */
function Eyebrow({ children }: { children: string }) {
  return <p className="text-caption font-medium tracking-[0.12em] text-brand-ink uppercase">[ {children} ]</p>;
}

/** The home page for visitors who are not signed in. Text only: it loads fast on a slow connection. */
export function LandingPage() {
  usePageMeta("Monibook · Créez et vendez vos produits digitaux");
  const switches = useModuleSwitches();
  const offers = useOffers();
  const features = FEATURES.filter((f) => switches[f.module]);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <PublicHeader dark />
      <main className="flex flex-1 flex-col">
        <section className="dark relative overflow-hidden bg-canvas text-foreground">
          <div
            className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(rgb(255_255_255/0.18)_1px,transparent_1px)] [background-size:6px_6px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
            aria-hidden
          />
          <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-6 px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24 sm:pb-28">
            <span className="inline-flex h-8 items-center gap-2 rounded-full border bg-card px-3 text-caption">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden /> Ebook, visuels, vidéos et textes réunis
            </span>
            <h1 className="text-[36px] leading-[1.05] font-semibold tracking-tight text-balance sm:text-[60px]">
              Créez et vendez vos produits digitaux{" "}
              <span className="text-brand-ink">de l'idée à la publicité</span>
            </h1>
            <p className="max-w-xl text-lead text-muted-foreground sm:text-lg">
              Une niche, un ebook complet en PDF, vos visuels, vos vidéos et vos textes de vente, réunis dans un même
              projet.
            </p>
            <ul className="flex flex-wrap justify-center gap-2">
              {features.slice(0, 4).map(({ module, icon: Icon, title }) => (
                <li key={module} className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-caption">
                  <Icon className="size-3.5 text-brand-ink" aria-hidden /> {title}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="pr-1.5">
                <Link to="/inscription">
                  Créer mon compte
                  <span className="ml-1 grid size-7 place-items-center rounded-full bg-white/20">
                    <ChevronRight className="size-4" aria-hidden />
                  </span>
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary"><Link to="/tarifs">Voir les tarifs</Link></Button>
            </div>
          </div>
        </section>

        <section id="fonctionnalites" className="scroll-mt-4 px-4 py-16 sm:px-6" aria-labelledby="features">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 rounded-[32px] border bg-background p-6 sm:p-10">
            <div className="flex flex-col items-center gap-3 text-center">
              <Eyebrow>Fonctionnalités</Eyebrow>
              <h2 id="features" className="max-w-2xl text-[28px] leading-tight font-semibold tracking-tight sm:text-[40px]">
                Tout ce qu'il faut pour lancer votre produit
              </h2>
              <p className="max-w-xl text-body text-muted-foreground">
                Chaque création se range dans votre projet : vous relisez, modifiez et téléchargez quand vous voulez.
              </p>
            </div>
            <ul className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ module, icon: Icon, title, text }) => (
                <li key={module} className="flex flex-col gap-3 rounded-card border bg-card p-2 pb-4">
                  <div className="grid h-28 place-items-center rounded-card bg-foreground/[0.04]">
                    <span className="grid size-11 place-items-center rounded-xl bg-background text-brand-ink shadow-raised">
                      <Icon className="size-5" aria-hidden />
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 px-3">
                    <h3 className="text-lead font-semibold">{title}</h3>
                    <p className="text-body text-muted-foreground">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="etapes" className="scroll-mt-4 px-4 pb-16 sm:px-6" aria-labelledby="steps">
          <div className="mx-auto flex max-w-6xl flex-col gap-8">
            <div className="flex flex-col gap-3">
              <Eyebrow>Comment ça marche</Eyebrow>
              <h2 id="steps" className="max-w-xl text-[28px] leading-tight font-semibold tracking-tight sm:text-[40px]">
                Trois étapes, un seul projet
              </h2>
            </div>
            <ol className="grid gap-3 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex flex-col gap-3 rounded-card border bg-background p-5">
                  <span className="text-caption font-semibold text-muted-foreground tabular-nums">0{i + 1}.</span>
                  <h3 className="text-lg font-semibold">{step.title}</h3>
                  <p className="text-body text-muted-foreground">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="px-4 pb-16 sm:px-6" aria-labelledby="price">
          <div className="dark relative mx-auto flex max-w-6xl flex-col items-center gap-4 overflow-hidden rounded-[32px] bg-canvas px-6 py-14 text-center text-foreground">
            <div
              className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(rgb(255_255_255/0.18)_1px,transparent_1px)] [background-size:6px_6px]"
              aria-hidden
            />
            <h2 id="price" className="relative max-w-xl text-[28px] leading-tight font-semibold tracking-tight sm:text-[40px]">
              Prêt à lancer votre produit ?
            </h2>
            {offers.data && (
              <p className="relative max-w-lg text-body text-muted-foreground">
                Un accès sans abonnement : {formatFcfa(offers.data.access.price_fcfa)} une seule fois
                {offers.data.access.credits > 0 && `, avec ${formatCredits(offers.data.access.credits)} pour démarrer`}.
                Vous rechargez vos crédits quand vous en avez besoin.
              </p>
            )}
            <div className="relative flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg"><Link to="/inscription">Créer mon compte</Link></Button>
              <Button asChild size="lg" variant="secondary"><Link to="/tarifs">Détail des tarifs</Link></Button>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
