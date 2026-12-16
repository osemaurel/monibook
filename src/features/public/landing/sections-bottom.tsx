import { ArrowUpRight, Clapperboard, Compass, FileText, Image, PenLine, Search, X } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Legal, ModuleSwitches, Offers } from "@/features/settings/public-settings";
import { formatCredits, formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EbookSpread, LaunchKitCard, ProjectCard, WritingCard } from "./mockups";
import { CheckBadge, IconDisc, Letters, MarkTile } from "./parts";

/** "a", "a et b", "a, b et c". */
export function joinFr(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/* ---------------------------------------------------------------- how it works */

function Connector({ flip }: { flip?: boolean }) {
  const d = flip
    ? "M3 0V22C3 48 18 58 46 62L496 122C530 127 553 140 553 172V200"
    : "M553 0V22C553 48 538 58 510 62L60 122C26 127 3 140 3 172V200";
  const id = flip ? "conn-b" : "conn-a";
  return (
    <svg className="conn" style={{ marginLeft: 272, width: 556, height: 200 }} viewBox="0 0 556 200" fill="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="556" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={flip ? "#B5A755" : "#C9C6FF"} />
          <stop offset="1" stopColor={flip ? "#A3A0FF" : "#AAABFA"} />
        </linearGradient>
      </defs>
      <path d={d} stroke={`url(#${id})`} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function PhoneConnector() {
  return (
    <svg className="m-conn m-only" width="40" height="35" viewBox="0 0 40 35" fill="none" aria-hidden>
      <path d="M20 1V34" stroke="#AAABFA" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Step({ n, title, phoneTitle, text, media, side, titleWidth, wide, extra }: {
  n?: number;
  title: string;
  phoneTitle?: string;
  text: string;
  media: ReactNode;
  side: string;
  titleWidth: number;
  wide?: boolean;
  extra?: ReactNode;
}) {
  return (
    <div className={cn("step", wide && "g20", side)} data-a={0}>
      <div className="st-txt">
        {n ? <div className="num"><span>{n}</span></div> : null}
        <h3 className="h35 white d-only" style={{ maxWidth: titleWidth }}>{title}</h3>
        <p className="st-mt m-only">{phoneTitle ?? title}</p>
        <p className="st-p">{text}</p>
        {extra}
      </div>
      <div className="st-media">{media}</div>
    </div>
  );
}

export function Steps({ switches: sw }: { switches: ModuleSwitches }) {
  const kit = [
    ...(sw.visuals ? ["visuels publicitaires"] : []),
    ...(sw.videos ? ["vidéos"] : []),
    ...(sw.copy ? ["textes de vente"] : []),
  ];
  const words = [
    ...(sw.visuals ? ["Visuels", "Carré 1:1"] : []),
    ...(sw.videos ? ["Vidéo", "Voix off"] : []),
    ...(sw.copy ? ["Accroches", "Page de vente", "E-mails", "Légendes"] : []),
  ];
  return (
    <section className="hiring night" id="etapes">
      <h2 className="h48 white hiring-h" data-a={0}>Comment ça marche</h2>
      <p className="lead white80 w804 hiring-p d-only" data-a={30}>
        Vous apportez l’idée et vos choix. Monibook fait le gros du travail, étape par étape, et vous validez le
        résultat.
      </p>
      <div className="steps w1100">
        <Step
          n={1}
          title="Créez votre projet."
          text={`Décrivez votre produit, votre public et votre offre${sw.niches ? ", ou partez d’une niche déjà évaluée" : ""}. Tout ce que vous créerez ensuite s’appuie dessus.`}
          media={<ProjectCard />}
          side="img-r"
          titleWidth={480}
        />
        <Connector /><PhoneConnector />
        <Step
          n={2}
          title={sw.ebook ? "Monibook écrit votre ebook, étape par étape." : "Monibook crée vos contenus, étape par étape."}
          text={sw.ebook
            ? "Titre, résumé, plan, chapitres et couverture : vous relisez et modifiez chaque étape avant de passer à la suivante."
            : "Vous relisez et modifiez chaque création avant de l’utiliser."}
          media={<WritingCard />}
          side="img-l"
          titleWidth={460}
        />
        {kit.length > 0 && (
          <>
            <svg className="conn-s" viewBox="0 0 6 67" aria-hidden><path d="M3 0V67" stroke="#AAABFA" strokeOpacity=".8" strokeWidth="3" /></svg>
            <PhoneConnector />
            <Step
              wide
              title="Puis tout ce qu’il faut pour le vendre."
              phoneTitle="Puis tout ce qu’il faut pour le vendre."
              text={`${capitalize(joinFr(kit))} reprennent la promesse de votre ${sw.ebook ? "ebook" : "produit"}, pour un message cohérent partout.`}
              media={<LaunchKitCard words={words} />}
              side="img-l"
              titleWidth={460}
            />
          </>
        )}
        <Connector flip /><PhoneConnector />
        <Step
          wide
          n={3}
          title="Publiez, vendez, puis recommencez."
          text="Téléchargez vos fichiers, lancez vos publicités et passez au produit suivant : tout reste rangé dans votre espace."
          media={<ReadyCard />}
          side="img-r nh"
          titleWidth={430}
          extra={<Link className="btn btn-sm btn-white st-btn d-only" to="/inscription">Créer mon compte</Link>}
        />
        <Link className="btn btn-sm btn-white m-only m-wide st-btn-m" to="/inscription">Créer mon compte</Link>
      </div>
    </section>
  );
}

function ReadyCard() {
  return (
    <div className="nh-card" aria-hidden>
      <div className="nh-grad" />
      <div className="nh-group">
        <div className="nh-item">
          <div className="nh-avs">
            <IconDisc icon={FileText} tone="ink" size={70} iconSize={28} className="nh-a1" />
            <IconDisc icon={Image} tone="org" size={78} iconSize={30} className="nh-a2" />
            <IconDisc icon={Clapperboard} tone="lav" size={70} iconSize={28} className="nh-a3" />
          </div>
          <p className="nh-t">Prêt à vendre !</p>
          <p className="nh-d">Votre ebook, vos visuels<br />et votre vidéo vous attendent.</p>
        </div>
        <div className="bubble b1">🥳</div><div className="bubble b2">🎉</div><div className="bubble b3">👏</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- comparison */

const ROWS: { label: string; alone: string | null; agencies: string | null; ours: string }[] = [
  { label: "Coût", alone: "Des heures de votre temps", agencies: "Un devis par livrable", ours: "Crédits, sans abonnement" },
  { label: "Ce qu’il faut savoir faire", alone: "Rédaction, design, vidéo…", agencies: "Briefer chaque prestataire", ours: "Vos idées et vos choix" },
  { label: "Cohérence", alone: "À vérifier vous-même", agencies: "Variable selon chacun", ours: "Tout part du même projet" },
  { label: "Tout au même endroit", alone: null, agencies: null, ours: "Un projet, tous vos fichiers" },
];

function Cross() {
  return <X className="ic" size={15} strokeWidth={2} color="rgba(37,23,42,.45)" aria-label="Non" />;
}

function OursHead() {
  return <span className="ic" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 700, color: "#181229", letterSpacing: "-.5px" }}><MarkTile size={20} />Monibook</span>;
}

export function Compare() {
  const [dot, setDot] = useState(0);
  return (
    <section className="ctable cream">
      <h2 className="h48 t-h" data-a={0}>Bien plus simple que de tout faire seul</h2>
      <div className="tbl d-only" data-a={30} role="table" aria-label="Comparaison">
        <div className="th" /><div className="th"><p>Tout faire seul</p></div><div className="th"><p>Passer par des prestataires</p></div>
        <div className="th ours"><OursHead /></div>
        {ROWS.map((r, i) => (
          <div key={r.label} style={{ display: "contents" }}>
            <div className={cn("td lab", `r${i}`)}><p>{r.label}</p></div>
            <div className="td">{r.alone ? <p>{r.alone}</p> : <Cross />}</div>
            <div className="td">{r.agencies ? <p>{r.agencies}</p> : <Cross />}</div>
            <div className={cn("td ours", `r${i}`)}><CheckBadge /><p>{r.ours}</p></div>
          </div>
        ))}
      </div>
      <div className="mtbl m-only" data-a={30}>
        <div className="mtb-labels">{ROWS.map((r) => <div key={r.label} className="mtb-row"><p>{r.label}</p></div>)}</div>
        <div className="mtb-scroll" onScroll={(e) => setDot(Math.round(e.currentTarget.scrollLeft / 215))}>
          <div className="mtb-col ours">
            <div className="mtb-head"><OursHead /></div>
            {ROWS.map((r) => <div key={r.label} className="mtb-cell"><CheckBadge /><p>{r.ours}</p></div>)}
          </div>
          <div className="mtb-col">
            <div className="mtb-head"><p>Tout faire seul</p></div>
            {ROWS.map((r) => <div key={r.label} className="mtb-cell">{r.alone ? <p>{r.alone}</p> : <Cross />}</div>)}
          </div>
          <div className="mtb-col">
            <div className="mtb-head"><p>Passer par des prestataires</p></div>
            {ROWS.map((r) => <div key={r.label} className="mtb-cell">{r.agencies ? <p>{r.agencies}</p> : <Cross />}</div>)}
          </div>
        </div>
        <div className="mtb-dots" aria-hidden>{[0, 1, 2].map((i) => <i key={i} className={cn(i === dot && "on")} />)}</div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- mission */

export function Mission() {
  return (
    <section className="about cream">
      <div className="about-bg" />
      <div className="about-fade" />
      <div className="about-copy">
        <h2><Letters lines={["Nous voulons que", "chaque savoir-faire", "trouve ses clients."]} className="inter48" delays={[0, 50, 100]} /></h2>
        <p className="about-p" data-a={30}>
          Partout, des gens maîtrisent une recette, une technique ou une méthode qui pourrait aider beaucoup d’autres
          personnes. Mais écrire un livre, créer des publicités et monter des vidéos demande du temps, des outils et
          des prestataires.
          <br /><br />
          Monibook réunit tout ce travail dans une seule application. Vous apportez l’idée et vos choix : Monibook
          écrit, met en page, illustre et prépare votre lancement.
        </p>
        <p className="about-p p2" data-a={60}>
          Notre objectif : que chaque créateur puisse lancer un produit professionnel depuis son téléphone, sans
          abonnement, en ne payant que ce qui réussit.
        </p>
      </div>
    </section>
  );
}

export function EbookShowcase() {
  return (
    <section className="readmore cream">
      <h2 className="h48 w700" data-a={0}>Un ebook soigné, de la couverture au dernier chapitre</h2>
      <div data-a={30}><EbookSpread /></div>
      <div data-a={60}><Link className="btn btn-lg btn-black rm-btn" to="/inscription">Créer mon premier ebook</Link></div>
    </section>
  );
}

/* ---------------------------------------------------------------- tools */

type Tool = {
  module: keyof ModuleSwitches;
  title: string;
  prep: string;
  icon: typeof Compass;
  where: string;
  lead: string;
  pair: string[];
  tones: ("ink" | "lav" | "org" | "pink" | "blue" | "kha")[];
  detail: string;
  last: [string, string];
};

const TOOLS: Tool[] = [
  { module: "niches", title: "Trouver votre niche", prep: "dans", icon: Compass, where: "le catalogue des niches", lead: "évaluées sur", pair: ["la demande", "la concurrence"], tones: ["lav", "pink"], detail: "Tendances de recherche", last: ["Raisons", "du score"] },
  { module: "ebook", title: "Écrire votre ebook", prep: "en", icon: FileText, where: "PDF prêt à vendre", lead: "avec", pair: ["couverture", "mise en page"], tones: ["ink", "lav"], detail: "De 20 à plus de 100 pages", last: ["Chaque étape", "modifiable"] },
  { module: "visuals", title: "Créer vos visuels publicitaires", prep: "pour", icon: Image, where: "Facebook, Instagram, TikTok et WhatsApp", lead: "en", pair: ["carré", "vertical"], tones: ["org", "pink"], detail: "4 concepts par lot", last: ["Prêts", "à publier"] },
  { module: "videos", title: "Produire vos vidéos", prep: "en", icon: Clapperboard, where: "HD, sans filigrane", lead: "avec", pair: ["musique", "voix off"], tones: ["blue", "lav"], detail: "Motion design ou face caméra", last: ["9:16", "ou 16:9"] },
  { module: "copy", title: "Rédiger vos textes de vente", prep: "pour", icon: PenLine, where: "vos pubs, votre page de vente et vos e-mails", lead: "en", pair: ["plusieurs angles"], tones: ["pink"], detail: "Accroches et légendes", last: ["Description", "produit"] },
  { module: "competition", title: "Analyser une pub concurrente", prep: "depuis", icon: Search, where: "un lien ou une capture d’écran", lead: "révèle", pair: ["l’angle", "la promesse"], tones: ["kha", "org"], detail: "Forces et faiblesses", last: ["Angles", "inexploités"] },
];

export function Tools({ switches }: { switches: ModuleSwitches }) {
  const tools = TOOLS.filter((t) => switches[t.module]);
  if (tools.length === 0) return null;
  return (
    <section className="jobs cream">
      <h2 className="h48 w700" data-a={0}>Choisissez par où commencer</h2>
      <p className="jobs-p" data-a={30}>
        Chaque outil s’utilise seul ou à la suite des autres, avec son coût affiché avant de lancer.
      </p>
      <div className="job-list">
        {tools.map((t) => (
          <div key={t.module} className={cn("job", t.pair.length === 1 && "one")} data-a={0}>
            <div className="job-top">
              <h3 className="job-t">{t.title}</h3>
              <Link className="view" to="/inscription"><ArrowUpRight size={11} strokeWidth={2.4} aria-hidden /><span>Essayer</span></Link>
            </div>
            <p className="job-at"><span>{t.prep}</span><span className="jlogo"><t.icon size={12} strokeWidth={2.2} aria-hidden /></span><b>{t.where}</b></p>
            <p className="job-meta">
              <span className="d-only-i">{t.lead}</span>
              <span className="javs d-only-i" aria-hidden>{t.tones.map((tone) => <span key={tone} className={cn("jav", `g-${tone}`)} />)}</span>
              <span className="d-only-i jn">
                {t.pair.map((p, i) => <span key={p} style={{ display: "contents" }}>{i > 0 && <span>&amp;</span>}<span>{p}</span></span>)}
              </span>
              <i className="d-only-i" />
              <span>{t.detail}</span><i /><span>{t.last[0]}</span><span>{t.last[1]}</span>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- final call */

export function FinalCta({ offers, switches }: { offers: Offers | null; switches: ModuleSwitches }) {
  const access = offers?.access;
  const text = access
    ? `Accès à ${formatFcfa(access.price_fcfa)}, payé une seule fois${access.credits > 0 ? `, avec ${formatCredits(access.credits)} inclus` : ""}. Sans abonnement.`
    : "Sans abonnement. Vos crédits sont rendus si une génération échoue.";
  const minis = [
    { on: switches.ebook, icon: FileText, bg: "rgb(228,242,32)" },
    { on: switches.visuals, icon: Image },
    { on: switches.videos, icon: Clapperboard },
    { on: switches.copy, icon: PenLine },
    { on: switches.niches, icon: Compass },
  ].filter((m) => m.on).slice(0, 4);
  return (
    <section className="cta cream">
      <div className="cta-card" data-a={0}>
        <div className="cta-bg" />
        <div className="cta-in">
          <h2 className="serif48">Votre prochain produit commence aujourd’hui.</h2>
          <div className="cta-row">
            <span className="minis" aria-hidden>
              {minis.map(({ icon: Icon, bg }, i) => <span key={i} className="mini" style={bg ? { background: bg } : undefined}><Icon size={14} strokeWidth={2.2} /></span>)}
            </span>
            <span className="cta-tx">{text}</span>
          </div>
          <Link className="btn btn-lg btn-white cta-btn" to="/inscription">Créer mon compte et commencer</Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- questions */

const EASE = "cubic-bezier(.4,0,.2,1)";

function FaqItem({ question, answers, startOpen }: { question: string; answers: string[]; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const body = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  // Once the state has caught up with a closing animation, drop the animation before the next paint.
  useLayoutEffect(() => {
    if (!open) body.current?.getAnimations?.().forEach((a) => a.cancel());
  }, [open]);

  const toggle = () => {
    const b = body.current;
    const h = inner.current?.offsetHeight ?? 0;
    const animate = !!b && "animate" in b && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!open) {
      setOpen(true);
      if (animate) b.animate([{ height: "0px" }, { height: `${h}px` }], { duration: 350, easing: EASE });
    } else if (animate) {
      b.animate([{ height: `${h}px` }, { height: "0px" }], { duration: 300, easing: EASE, fill: "forwards" })
        .finished.then(() => setOpen(false)).catch(() => {});
    } else {
      setOpen(false);
    }
  };

  return (
    <div className={cn("fq", open && "open")}>
      <button type="button" className="fq-h" aria-expanded={open} onClick={toggle}>
        <span className="fq-q">{question}</span>
        <span className="tog" aria-hidden><i className="bar-i" /><i className="bar-h" /></span>
      </button>
      <div className="fq-b" ref={body}>
        <div className="fq-in" ref={inner}>{answers.map((a) => <p key={a}>{a}</p>)}</div>
      </div>
    </div>
  );
}

export function Faq({ switches: sw, offers }: { switches: ModuleSwitches; offers: Offers | null }) {
  const [desktop] = useState(() => typeof window !== "undefined" && window.innerWidth >= 810);
  const can = [
    ...(sw.niches ? ["trouvez une niche"] : []),
    ...(sw.ebook ? ["générez un ebook complet en PDF"] : []),
    ...(sw.visuals ? ["produisez vos visuels publicitaires"] : []),
    ...(sw.videos ? ["vos vidéos"] : []),
    ...(sw.copy ? ["rédigez vos textes de vente"] : []),
  ];
  const access = offers?.access;
  const items: [string, string[]][] = [
    ["Qu’est-ce que Monibook ?", [
      `Monibook est une suite de création de produits digitaux.${can.length ? ` Vous y ${joinFr(can)}.` : ""}`,
      "Tout s’organise autour d’un projet : chaque création repart de votre produit, de votre public et de votre offre, pour un lancement cohérent du début à la fin.",
    ]],
    ["Faut-il savoir écrire ou faire du design ?", [
      "Non. Vous décrivez votre idée et vous faites vos choix ; Monibook rédige, met en page et crée vos supports.",
      "Vous relisez et modifiez le résultat avant de l’utiliser.",
    ]],
    ["Comment fonctionnent les crédits ?", [
      "Chaque génération a un coût en crédits, affiché avant que vous la lanciez.",
      "Au lancement, les crédits sont mis de côté. Ils ne sont débités que si la génération réussit ; si elle échoue, ils vous sont rendus.",
    ]],
    ["Y a-t-il un abonnement ?", [
      access
        ? `Non. Vous payez l’accès une seule fois, ${formatFcfa(access.price_fcfa)}${access.credits > 0 ? `, avec ${formatCredits(access.credits)} inclus` : ""}. Quand vous voulez plus de crédits, vous achetez un pack, sans engagement.`
        : "Non. Vous payez l’accès une seule fois, puis vous rechargez des crédits quand vous en avez besoin. Aucun prélèvement automatique.",
    ]],
    ["Et si je ferme la page pendant une génération ?", [
      "Elle continue sans vous. Le résultat est enregistré dans votre projet et vous le retrouvez à votre retour, avec une notification quand une génération longue se termine.",
    ]],
    ...(offers ? [["Comment se passe le paiement ?", [
      "Le paiement se fait en francs CFA, sur la page sécurisée de notre partenaire de paiement. Votre accès ou vos crédits sont attribués dès que le paiement est confirmé, et un reçu vous est envoyé par e-mail.",
    ]] as [string, string[]]] : []),
  ];
  return (
    <section className="faq cream">
      <div className="faq-in w1100">
        <h2 className="h35 faq-t" data-a={0}>Questions fréquentes</h2>
        <div className="fq-list" data-a={30}>
          {items.map(([q, a], i) => <FaqItem key={q} question={q} answers={a} startOpen={desktop && i === 0} />)}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- footer */

export function Footer({ legal, offers }: { legal: Legal; offers: Offers | null }) {
  return (
    <footer className="foot cream">
      <div className="foot-grad" aria-hidden><div /></div>
      <div className="foot-cta">
        <h2 className="d-only"><Letters lines={["Votre idée mérite", "d’être vendue."]} className="serif80" delays={[0, 60]} /></h2>
        <h2 className="serif32 m-only" data-a={0}>Votre idée mérite d’être vendue.</h2>
        <div data-a={60}><Link className="btn btn-lg btn-black foot-btn" to="/inscription">Créer mon compte</Link></div>
      </div>
      <div className="foot-main w1100">
        <div className="foot-l">
          <div className="foot-logo"><MarkTile size={29} />Monibook</div>
          {legal.email && (
            <>
              <p className="git">Nous écrire</p>
              <p className="mail"><a href={`mailto:${legal.email}`}>{legal.email}</a></p>
            </>
          )}
        </div>
        <div className="foot-r">
          <Link className="sub" to="/tarifs">
            <span className="sub-ic" aria-hidden>
              <i style={{ left: 4, top: 22, width: 46, height: 12, background: "linear-gradient(90deg,#D8CB86,#9F9658)" }} />
              <i style={{ left: 14, top: 36, width: 46, height: 12, background: "linear-gradient(90deg,#C9C6FF,#8E88F0)" }} />
              <i style={{ left: 8, top: 50, width: 46, height: 12, background: "linear-gradient(90deg,#FFC768,#FF8A3A)" }} />
              <i style={{ left: 68, top: 12, width: 10, height: 10, background: "#FF6A2B" }} />
            </span>
            <span className="sub-t"><span>Voir les tarifs : un accès, sans abonnement</span><span className="d-only-i" aria-hidden>→</span></span>
            <span className="sub-d d-only">
              {offers
                ? "Le prix de l’accès, les packs de crédits et le coût de chaque création, affichés clairement avant tout paiement."
                : "Le coût en crédits de chaque création, affiché clairement avant chaque lancement."}
            </span>
            <span className="sub-d m-only">
              {offers ? "Le prix de l’accès, les packs de crédits et le coût de chaque création." : "Le coût en crédits de chaque création."}
            </span>
            <span className="btn-tiny m-only">Voir les tarifs</span>
          </Link>
          <div className="foot-bot">
            <p>© {new Date().getFullYear()} {legal.company ?? "Monibook"}. Tous droits réservés.</p>
            <p className="legal">
              <Link to="/cgv">CGV</Link><i /><Link to="/mentions-legales">Mentions légales</Link><i /><Link to="/confidentialite">Confidentialité</Link>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
