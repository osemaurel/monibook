import {
  Baby, CakeSlice, Camera, Check, ChefHat, ChevronLeft, ChevronRight, Compass,
  Egg, FileText, Flower2, Image, Languages, Leaf, Lightbulb, Megaphone,
  PiggyBank, Save, ShieldCheck, Shirt, ShoppingBag, Sprout, Store, Tag, User, Wallet,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { ModuleSwitches } from "@/features/settings/public-settings";
import { cn } from "@/lib/utils";
import { AdsPanel, EbookPanel, NichePanel } from "./mockups";
import { ab, IconDisc, Letters, MarkTile, Marquee, Wordmark } from "./parts";

/* ---------------------------------------------------------------- navigation */

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const close = () => setMenu(false);

  return (
    <header className={cn("nav", scrolled && "scrolled", menu && "menu")}>
      <div className="nav-bg" />
      <div className="nav-in">
        <a className="nav-logo" href="#haut" aria-label="Monibook, haut de page" data-a={0}>
          <MarkTile size={24} />Monibook
        </a>
        <nav className="nav-mid" aria-label="Sections">
          <a className="nav-link" href="#fonctionnalites" data-a={30}><span className="pill" /><span>Fonctionnalités</span></a>
          <a className="nav-link" href="#etapes" data-a={60}><span className="pill" /><span>Comment ça marche</span></a>
          <Link className="nav-link" to="/tarifs" data-a={90}><span className="pill" /><span>Tarifs</span></Link>
        </nav>
        <div className="nav-right">
          <Link className="nav-link" to="/connexion" data-a={120}><span className="pill" /><span>Connexion</span></Link>
          <Link className="btn btn-sm btn-black" to="/inscription" data-a={150}>Créer un compte</Link>
        </div>
        <div className="nav-m">
          <Link className="btn-outline-tiny" to="/inscription">S’inscrire</Link>
          <Link className="icon-box" to="/connexion" aria-label="Se connecter"><User size={17} strokeWidth={1.8} aria-hidden /></Link>
          <button type="button" className="icon-box burger" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <i /><i /><i />
          </button>
        </div>
      </div>
      <div className="m-menu">
        <a href="#haut" onClick={close}>Accueil</a>
        <a href="#fonctionnalites" onClick={close}>Fonctionnalités</a>
        <a href="#etapes" onClick={close}>Comment ça marche</a>
        <Link to="/tarifs" onClick={close}>Tarifs</Link>
        <Link className="btn btn-sm btn-outline wide" to="/connexion">Se connecter</Link>
        <Link className="btn btn-sm btn-black wide" to="/inscription">Créer un compte</Link>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

export function Hero() {
  return (
    <section className="hero cream" id="haut">
      <div className="stage d-only" aria-hidden>
        <div className="abs hero-grad" data-a={0}><div className="hg" /></div>
        <div className="hcard" style={ab(236, 519, 287, 183)} data-a={90}>
          <div className="hc-top"><span className="t14b">Votre idée</span><Lightbulb size={16} strokeWidth={2} color="#181229" /></div>
          <div className="hc-person">
            <IconDisc icon={ChefHat} tone="pink" size={50} className="pic" />
            <div><p className="hc-name" style={{ fontWeight: 600, color: "rgba(24,18,41,.8)" }}>Recettes express</p><p className="hc-role">Niche · cuisine du quotidien</p></div>
          </div>
          <div className="hc-chip"><Compass size={17} strokeWidth={2} color="#181229" /><span className="mut">Demande</span><b>en hausse</b></div>
        </div>
        <div className="hcard" style={ab(917, 544, 284, 183)} data-a={120}>
          <div className="hc-top"><Check size={17} strokeWidth={2.4} color="#181229" style={{ margin: "2px 3px 0" }} /><span className="t14b">Prêt à vendre</span></div>
          <div className="hc-person">
            <IconDisc icon={FileText} tone="ink" size={50} className="pic" />
            <div><p className="hc-name" style={{ fontWeight: 500, color: "#181229" }}>Le guide express</p><p className="hc-role">Ebook PDF · 28 pages</p></div>
          </div>
          <div className="hc-chip"><Image size={17} strokeWidth={2} color="#181229" /><span className="mut">Avec</span><b>4 visuels et 1 vidéo</b></div>
        </div>
      </div>

      <div className="stage-m m-only" aria-hidden>
        <div className="abs hero-grad-m" data-a={0}><div className="hg" /></div>
        <div className="hcard m" style={ab(26, 401, 221, 89)} data-a={90}>
          <div className="hc-person">
            <IconDisc icon={ChefHat} tone="pink" size={32} className="pic" />
            <div><p className="m-name">Recettes express</p><p className="m-role">Niche · cuisine du quotidien</p></div>
          </div>
          <div className="hc-chip m"><Compass size={17} strokeWidth={2} color="#181229" /><span className="mut">Demande</span><b>en hausse</b></div>
        </div>
        <div className="hcard m" style={ab(146, 570, 220, 89)} data-a={150}>
          <div className="hc-person">
            <IconDisc icon={FileText} tone="ink" size={32} className="pic" />
            <div><p className="m-name">Le guide express</p><p className="m-role">Ebook PDF · 28 pages</p></div>
          </div>
          <div className="hc-chip m"><Image size={17} strokeWidth={2} color="#181229" /><span className="mut">Avec</span><b>4 visuels et 1 vidéo</b></div>
        </div>
      </div>

      <div className="hero-copy">
        <h1 className="d-only">
          <Letters lines={["Créez votre produit digital,", "de l’idée jusqu’à la vente."]} className="disp64" delays={[0, 50]} />
        </h1>
        <h1 className="m-only">
          <Letters lines={["Créez votre produit", "digital, de l’idée", "jusqu’à la vente."]} className="disp64" delays={[0, 50, 100]} />
        </h1>
        <p className="lead d-only" data-a={30}>Niche, ebook, visuels, vidéos et textes de vente : tout votre lancement au même endroit.</p>
        <p className="lead m-only" data-a={30}>Tout votre lancement, au même endroit.</p>
        <div data-a={60}><Link className="btn btn-lg btn-black hero-btn" to="/inscription">Créer mon compte</Link></div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- topics (moving rows) */

type Word = { icon?: typeof ChefHat; label: string; look?: "serif" | "caps" | "light" };

const TOPIC_ROWS: { speed: number; words: Word[] }[] = [
  { speed: 30, words: [
    { icon: ChefHat, label: "Cuisine" }, { label: "Couture", look: "serif" }, { icon: Flower2, label: "Beauté" },
    { label: "Coiffure", look: "caps" }, { icon: CakeSlice, label: "Pâtisserie", look: "serif" }, { icon: Shirt, label: "Mode", look: "light" },
  ] },
  { speed: 65, words: [
    { icon: Wallet, label: "Finances perso" }, { icon: PiggyBank, label: "Épargne", look: "serif" }, { label: "Immobilier", look: "caps" },
    { icon: Store, label: "Business en ligne" }, { icon: Megaphone, label: "Marketing digital", look: "light" }, { icon: ShoppingBag, label: "E-commerce", look: "serif" },
  ] },
  { speed: 50, words: [
    { icon: Baby, label: "Parentalité" }, { label: "Fitness", look: "caps" }, { icon: Leaf, label: "Bien-être", look: "serif" },
    { icon: Languages, label: "Langues" }, { icon: Camera, label: "Photographie", look: "light" }, { icon: Egg, label: "Élevage", look: "serif" },
    { icon: Sprout, label: "Agriculture" },
  ] },
];

export function Topics() {
  return (
    <section className="logos cream">
      <h2 className="h48 w740" data-a={0}>Dans chaque domaine, des clients attendent votre produit.</h2>
      <p className="lead w620 logos-p" data-a={30}>
        Cuisine, couture, beauté, finances, parentalité… Partout, des gens paient pour apprendre ce que vous savez
        déjà faire. Monibook vous aide à en faire un produit.
      </p>
      <div className="mq-rows home-rows" data-a={60}>
        {TOPIC_ROWS.map((row) => (
          <Marquee key={row.speed} speed={row.speed} className="mq-home">
            {row.words.map((w) => <Wordmark key={w.label} {...w} color="#181229" />)}
          </Marquee>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- features (tabs) */

type Tab = {
  key: string;
  title: [string, string];
  icon: typeof Compass;
  bar: string;
  tag: { text: string; bg: string; color: string };
  heading: string;
  points: string[];
  panel: React.ReactNode;
};

function featureTabs(sw: ModuleSwitches): Tab[] {
  const tabs: Tab[] = [];
  if (sw.niches || sw.competition) {
    tabs.push({
      key: "niche",
      title: ["Trouvez", "votre niche"],
      icon: Compass,
      bar: "rgb(198,168,236),rgb(247,101,95)",
      tag: { text: sw.niches && sw.competition ? "Niches et veille" : sw.niches ? "Niches" : "Veille", bg: "rgb(253,222,220)", color: "rgb(137,33,44)" },
      heading: "Partez d’un marché qui achète déjà",
      points: [
        ...(sw.niches ? [
          "Des niches mesurées sur les publicités qui tournent : annonceurs actifs, publicités qui durent, nouvelles publicités et recherches.",
          "Les raisons de chaque score, pour décider en connaissance de cause.",
        ] : []),
        ...(sw.competition ? [
          "La veille : les publicités de produits digitaux qui tournent en ce moment, en Afrique et à l’international.",
          "Collez le lien d’une publicité concurrente : son angle, ses forces et ce qu’elle oublie.",
        ] : []),
      ],
      panel: <NichePanel />,
    });
  }
  if (sw.ebook) {
    tabs.push({
      key: "ebook",
      title: ["Créez", "votre ebook"],
      icon: FileText,
      bar: "#A391EC,#CFE0F8",
      tag: { text: "Ebook", bg: "rgb(221,227,250)", color: "rgb(63,58,140)" },
      heading: "Un ebook complet, prêt à vendre en PDF",
      points: [
        "Titre, résumé, plan et chapitres rédigés pour votre public.",
        "Une couverture et une mise en page soignées, de 20 à plus de 100 pages.",
        "Vous relisez et modifiez chaque étape avant de passer à la suivante.",
      ],
      panel: <EbookPanel />,
    });
  }
  if (sw.visuals || sw.videos || sw.copy) {
    tabs.push({
      key: "ads",
      title: ["Lancez", "vos pubs"],
      icon: Megaphone,
      bar: "#FFC768,#FF8A3A",
      tag: { text: "Marketing", bg: "rgb(255,230,202)", color: "rgb(114,61,15)" },
      heading: "Des pubs qui donnent envie d’acheter",
      points: [
        ...(sw.visuals ? ["Des visuels publicitaires par lots de 4, en carré ou en vertical."] : []),
        ...(sw.videos ? ["Des vidéos en motion design avec musique, en HD et sans filigrane."] : []),
        ...(sw.copy ? ["Accroches, page de vente, e-mails : vos textes en plusieurs angles."] : []),
      ],
      panel: <AdsPanel video={sw.videos} />,
    });
  }
  return tabs;
}

function CheckBullet() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="8" cy="8" r="6.6" opacity=".45" /><path d="M5.2 8.2l1.9 1.9 3.7-4" />
    </svg>
  );
}

export function Features({ switches }: { switches: ModuleSwitches }) {
  const tabs = featureTabs(switches);
  const [cur, setCur] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [inView, setInView] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const active = Math.min(cur, Math.max(tabs.length - 1, 0));

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (tabs.length === 0) return null;
  const show = (i: number) => {
    setCur(i);
    setCycle((c) => c + 1);
  };

  return (
    <section className="hiw cream" id="fonctionnalites">
      <h2 className="h48 w900" data-a={0}>Tout pour lancer votre produit</h2>
      <p className="lead w900 hiw-p" data-a={30}>
        Recherche, rédaction, design, vidéo et marketing : le travail d’une équipe entière, guidé par vos choix.
      </p>
      <div className="w1200 hiw-box" data-a={60}>
        <div className="hiwt" ref={box} style={{ "--hiwt-n": tabs.length } as CSSProperties}>
          <div className="hiwt-tabs" role="tablist">
            {tabs.map((t, i) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`onglet-${t.key}`}
                aria-selected={i === active}
                aria-controls={`panneau-${t.key}`}
                className={cn("hiwt-tab", i === active && "hiwt-on")}
                onClick={() => show(i)}
              >
                <div className="hiwt-bg">
                  <div
                    key={i === active ? `on-${cycle}` : "off"}
                    className="hiwt-bar"
                    style={{
                      background: `linear-gradient(90deg,${t.bar})`,
                      animationDuration: "7s",
                      animationPlayState: inView ? "running" : "paused",
                      ...(i === active ? {} : { animationName: "none", transform: "scaleX(0)" }),
                    }}
                    onAnimationEnd={() => i === active && show((active + 1) % tabs.length)}
                  />
                </div>
                <div className="hiwt-icon"><t.icon size={26} strokeWidth={1.7} aria-hidden /></div>
                <p className="hiwt-title">{t.title[0]}<br /> {t.title[1]}</p>
              </button>
            ))}
          </div>
          <div className="hiwt-modules">
            {tabs.map((t, i) => (
              <div
                key={i === active ? `${t.key}-${cycle}` : t.key}
                className={cn("hiwt-module", i === active && "hiwt-fade")}
                role="tabpanel"
                id={`panneau-${t.key}`}
                aria-labelledby={`onglet-${t.key}`}
                hidden={i !== active}
              >
                <div className="hiwt-copy">
                  <div className="hiwt-head">
                    <div className="hiwt-tag" style={{ background: t.tag.bg, color: t.tag.color }}>{t.tag.text}</div>
                    <h3 className="hiwt-h">{t.heading}</h3>
                  </div>
                  <ul className="hiwt-points">
                    {t.points.map((p) => <li key={p}><CheckBullet /><span>{p}</span></li>)}
                  </ul>
                </div>
                {t.panel}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- example hooks */

/** Examples of hooks Monibook writes: presented as examples, never as customer quotes. */
const HOOKS: [string, string, string][] = [
  ["« Vous dépensez 3 000 FCFA par jour en repas ? Voici 30 plats prêts en 20 minutes, pour moitié moins. »", "Cuisine", "économie"],
  ["« Arrêtez de payer pour chaque ourlet. Apprenez les 12 retouches qu’on vous facture le plus souvent. »", "Couture", "autonomie"],
  ["« Votre peau change dès que vous arrêtez ces 3 erreurs du matin. »", "Soins de la peau", "curiosité"],
  ["« J’ai mis deux ans à comprendre comment épargner avec un petit salaire. Ce guide vous l’explique en un week-end. »", "Finances personnelles", "histoire vécue"],
  ["« Des devoirs faits sans cris ni disputes : la routine du soir qui change tout à la maison. »", "Parentalité", "transformation"],
  ["« Vendez vos gâteaux sur commande sans boutique : prix, photos et livraison, tout est expliqué. »", "Pâtisserie", "opportunité"],
  ["« Trois coiffures que vos clientes demandent toutes cette saison. Les avez-vous dans votre catalogue ? »", "Coiffure", "tendance"],
  ["« Vous comprenez déjà l’anglais. Il vous manque 300 mots pour oser le parler. »", "Langues", "déclic"],
  ["« Votre premier poulailler rentable avec moins de 50 poussins : budget, soins et vente. »", "Élevage", "concret"],
  ["« Des photos de produits qui donnent envie d’acheter, avec votre téléphone et la lumière du jour. »", "Photographie", "simplicité"],
];

function HookCarousel() {
  const n = HOOKS.length;
  const STEP = 420;
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(n + 1);
  const [animated, setAnimated] = useState(false);
  const [width, setWidth] = useState(0);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const measure = () => {
      setWidth(box.current?.clientWidth ?? 0);
      setPhone(window.innerWidth < 810);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const go = (delta: number) => {
    setAnimated(true);
    setK((v) => v + delta);
  };
  const onEnd = () => {
    if (k < n || k >= 2 * n) {
      setAnimated(false);
      setK((((k - n) % n) + n) % n + n);
    }
  };
  const transform = phone ? undefined : `translateX(${width / 2 - 200 - k * STEP}px)`;

  return (
    <div className="testi" ref={box} data-a={90}>
      <div className={cn("t-track", animated && "anim")} style={{ transform }} onTransitionEnd={onEnd}>
        {[0, 1, 2].flatMap((copy) =>
          HOOKS.map(([quote, niche, angle], i) => (
            <div key={`${copy}-${i}`} className="tcard" aria-hidden={copy !== 0}>
              <p className="tq">{quote}</p>
              <div><p className="tn">Exemple d’accroche · {niche}</p><p className="tr">Angle : {angle}</p></div>
            </div>
          )))}
      </div>
      <div className="t-fade l" /><div className="t-fade r" />
      <button type="button" className="t-arrow l" aria-label="Exemple précédent" onClick={() => go(-1)}><ChevronLeft size={20} strokeWidth={2} /></button>
      <button type="button" className="t-arrow r" aria-label="Exemple suivant" onClick={() => go(1)}><ChevronRight size={20} strokeWidth={2} /></button>
    </div>
  );
}

export function Hooks({ switches }: { switches: ModuleSwitches }) {
  if (!switches.copy) return null;
  return (
    <section className="companies cream">
      <h2 className="h48 w650" data-a={0}>Des accroches qui donnent envie d’acheter</h2>
      <p className="lead w620 hooks-p" data-a={30}>Quelques exemples, avec un angle différent pour chaque niche.</p>
      <HookCarousel />
    </section>
  );
}

/* ---------------------------------------------------------------- promises */

const PROMISES = [
  { icon: ShieldCheck, title: "Payez ce qui réussit", text: "Si une génération échoue, vos crédits vous sont rendus.", w: 250 },
  { icon: Tag, title: "Le prix avant chaque action", text: "Le coût en crédits s’affiche avant chaque lancement.", w: 250 },
  { icon: Save, title: "Rien ne se perd", text: "Vos créations sont enregistrées, même si vous fermez la page.", w: 270 },
];

export function Promises() {
  return (
    <section className="quality cream">
      <h2 className="h48 q-h" data-a={0}>Sans abonnement, sans mauvaise surprise</h2>
      <div className="q-grid w1200" data-a={30}>
        {PROMISES.map(({ icon: Icon, title, text, w }) => (
          <div key={title} className="q-col">
            <div className="q-img"><Icon className="q-ic" strokeWidth={1.5} aria-hidden /></div>
            <div className="q-txt"><p className="q-t">{title}</p><p className="q-d" style={{ "--w": `${w}px` } as CSSProperties}>{text}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}
