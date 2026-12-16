import {
  ArrowRight, ChefHat, Clapperboard, Compass, Download, FileText, Image, Megaphone, PenLine, Play, Send,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MarkGlyph } from "./parts";

/*
 * Drawings of the product, in HTML, standing where screenshots would be. Each is laid out on a fixed
 * design size (px / 16 = em) and scales with its frame, so it stays sharp and light on any screen.
 */

const em = (px: number) => `${px / 16}em`;
function at(left: number, top: number, width?: number, height?: number, extra?: CSSProperties): CSSProperties {
  return {
    left: em(left), top: em(top),
    width: width === undefined ? undefined : em(width),
    height: height === undefined ? undefined : em(height),
    ...extra,
  };
}

/** Position of an element that has its own text size: em then refers to that size. */
function atText(left: number, top: number, size: number): CSSProperties {
  return { left: `${left / size}em`, top: `${top / size}em`, fontSize: em(size) };
}

function Frame({ width, className, children }: { width: number; className?: string; children: ReactNode }) {
  return (
    <div className={cn("mk", className)} aria-hidden>
      <div className="mk-in" style={{ "--mkw": width } as CSSProperties}>{children}</div>
    </div>
  );
}

function Tick() {
  return (
    <span className="mk-check">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </span>
  );
}

function Disc({ icon: Icon, tone, size }: { icon: typeof Compass; tone: string; size: number }) {
  return (
    <span className={cn("mk-ic", `g-${tone}`)} style={{ width: em(size), height: em(size) }}>
      <Icon strokeWidth={1.8} />
    </span>
  );
}

/* ---------------------------------------------------------------- tab panels (515 × 350) */

export function NichePanel() {
  return (
    <Frame width={515} className="hiwt-img">
      <div className="pn" />
      <div className="card" style={at(50, 38, 415, 274, { padding: em(22) })}>
        <div className="mk-row" style={{ gap: em(12) }}>
          <Disc icon={ChefHat} tone="pink" size={46} />
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: em(18), fontWeight: 600, lineHeight: 1.2 }}>Recettes express</p>
            <p className="mk-mut" style={{ fontSize: em(13) }}>Niche · cuisine du quotidien</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p className="niche-score"><span className="mk-grad" style={{ fontSize: em(34), lineHeight: 1 }}>62</span><span className="mk-mut" style={{ fontSize: em(13) }}>/100</span></p>
            <p className="mk-mut" style={{ fontSize: em(11) }}>Score de la niche</p>
          </div>
        </div>
        <div style={{ height: 1, background: "rgba(37,23,42,.08)", margin: `${em(16)} 0 ${em(14)}` }} />
        <div style={{ display: "flex", flexDirection: "column", gap: em(9), fontSize: em(14) }}>
          <p className="reason"><i style={{ background: "#7C6FE0" }} />Une demande régulière toute l’année</p>
          <p className="reason"><i style={{ background: "#F7655F" }} />Une concurrence encore abordable</p>
          <p className="reason"><i style={{ background: "#FF8A3A" }} />Des recherches en hausse</p>
        </div>
        <div className="mk-pill" style={{ marginTop: em(18), height: em(38), fontSize: em(13) }}>
          Créer un projet dans cette niche <ArrowRight />
        </div>
      </div>
    </Frame>
  );
}

export function EbookPanel() {
  const chapters = ["S’équiper sans se ruiner", "Les bases à préparer d’avance", "30 recettes en 20 minutes"];
  return (
    <Frame width={515} className="hiwt-img">
      <div className="pn p2" />
      <div className="card" style={at(50, 38, 415, 274, { padding: em(20) })}>
        <div style={{ display: "flex", gap: em(18) }}>
          <div className="cover-mk" style={{ width: em(112), height: em(156), padding: em(11), flex: "none", display: "flex", flexDirection: "column" }}>
            <p style={{ fontSize: em(7), letterSpacing: ".14em", textTransform: "uppercase", opacity: 0.75 }}>Guide pratique</p>
            <p className="cover-t" style={{ fontSize: em(17), marginTop: em(8) }}>Le guide des plats express</p>
            <p style={{ fontSize: em(8), marginTop: "auto", opacity: 0.8 }}>30 recettes, petit budget</p>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="mk-mut" style={{ fontSize: em(11), letterSpacing: ".08em", textTransform: "uppercase", fontWeight: 600 }}>Plan de l’ebook</p>
            <div style={{ display: "flex", flexDirection: "column", gap: em(10), marginTop: em(12), fontSize: em(13.5) }}>
              {chapters.map((c, i) => (
                <p key={c} className="mk-row"><Tick /><span>{i + 1}. {c}</span></p>
              ))}
              <p className="mk-row mk-mut"><span className="mk-dot" /><span>4. Menus de la semaine</span></p>
            </div>
          </div>
        </div>
        <div className="mk-row" style={{ marginTop: em(20), justifyContent: "space-between" }}>
          <p className="mk-mut" style={{ fontSize: em(12.5) }}>PDF · format court · 28 pages</p>
          <div className="mk-pill" style={{ height: em(36), padding: `0 ${em(14)}`, fontSize: em(12.5) }}>
            <Download /> Télécharger le PDF
          </div>
        </div>
      </div>
    </Frame>
  );
}

function Visual({ bg, title, video }: { bg: string; title: string; video?: boolean }) {
  return (
    <div className="vis" style={{ background: bg, width: em(84), height: em(84) }}>
      {video && <span className="play"><Play fill="currentColor" /></span>}
      <b style={{ fontSize: em(9.5) }}>{title}</b>
      {!video && <span className="cta-s" style={{ fontSize: em(6.5) }}>Commander</span>}
    </div>
  );
}

export function AdsPanel({ video }: { video: boolean }) {
  return (
    <Frame width={515} className="hiwt-img">
      <div className="pn p3" />
      <div className="card" style={at(42, 34, 431, 282, { padding: em(20) })}>
        <div className="mk-row" style={{ justifyContent: "space-between" }}>
          <p style={{ fontSize: em(14), fontWeight: 600 }}>Lot de 4 visuels</p>
          <p className="mk-mut" style={{ fontSize: em(12) }}>Carré · Facebook et Instagram</p>
        </div>
        <div style={{ display: "flex", gap: em(10), marginTop: em(14) }}>
          <Visual bg="linear-gradient(150deg,#FFC768,#FF8A3A)" title="Fini les repas à 3 000 FCFA" />
          <Visual bg="linear-gradient(150deg,#C9C6FF,#7C6FE0)" title="30 plats prêts en 20 minutes" />
          <Visual bg="linear-gradient(150deg,#2E2650,#181229)" title="Le guide des plats express" />
          {video
            ? <Visual bg="linear-gradient(150deg,#C6A8EC,#F7655F)" title="Vidéo 9:16" video />
            : <Visual bg="linear-gradient(150deg,#C6A8EC,#F7655F)" title="Cuisinez malin cette semaine" />}
        </div>
        <p className="mk-mut" style={{ fontSize: em(11), marginTop: em(16), letterSpacing: ".08em", textTransform: "uppercase", fontWeight: 600 }}>Accroche choisie</p>
        <p style={{ fontSize: em(15), marginTop: em(5), lineHeight: 1.3, fontFamily: '"Monibook Serif Text",Georgia,serif' }}>
          « Vous dépensez 3 000 FCFA par jour en repas ? Voici 30 plats prêts en 20 minutes. »
        </p>
      </div>
    </Frame>
  );
}

/* ---------------------------------------------------------------- steps (550 × 457) */

export function ProjectCard() {
  return (
    <Frame width={550} className="st-img">
      <div className="sc sc1" />
      <div className="card" style={at(86, 82, 378, 292, { padding: em(24) })}>
        <div className="mk-row" style={{ gap: em(10) }}>
          <span className="mk-ic" style={{ width: em(38), height: em(38), background: "#030828" }}><MarkGlyph size={20} /></span>
          <p className="mk-mut" style={{ fontSize: em(14) }}>Votre projet</p>
        </div>
        <p style={{ fontSize: em(26), fontWeight: 600, lineHeight: 1.12, letterSpacing: "-.04em", marginTop: em(14) }}>
          Le guide des plats express <span className="mk-mut">· ebook</span>
        </p>
        <p className="mk-mut" style={{ fontSize: em(13), marginTop: em(8) }}>Public : actifs pressés, petit budget</p>
        <div className="mk-pill" style={{ marginTop: em(20), height: em(44), justifyContent: "flex-start", padding: `0 ${em(10)}`, gap: em(8), fontSize: em(13) }}>
          <span style={{ display: "flex" }}>
            <Disc icon={Compass} tone="lav" size={24} />
            <span style={{ marginLeft: em(-6) }}><Disc icon={FileText} tone="pink" size={24} /></span>
            <span style={{ marginLeft: em(-6) }}><Disc icon={Image} tone="org" size={24} /></span>
          </span>
          <span className="mk-grad" style={{ fontWeight: 500 }}>Niche, ebook et publicités réunis</span>
        </div>
      </div>
    </Frame>
  );
}

function Orb({ icon: Icon, tone, x, y, size, plus }: { icon: typeof Compass; tone: string; x: number; y: number; size: number; plus?: boolean }) {
  return (
    <span className={cn("orb", `g-${tone}`)} style={at(x, y, size, size)}>
      <Icon strokeWidth={1.8} />
      {plus && <span className="plus">+</span>}
    </span>
  );
}

export function WritingCard() {
  return (
    <Frame width={550} className="st-img">
      <div className="sc sc2" />
      <div className="ring-r" style={at(55, 52, 440, 354)} />
      <div className="ring-r" style={at(105, 112, 340, 234)} />
      <Orb icon={Compass} tone="lav" x={185} y={44} size={52} />
      <Orb icon={PenLine} tone="kha" x={455} y={108} size={36} plus />
      <Orb icon={Image} tone="org" x={30} y={318} size={56} plus />
      <Orb icon={Clapperboard} tone="pink" x={398} y={326} size={50} />
      <span className="chip" style={atText(112, 102, 12.5)}><Tick />Plan validé</span>
      <span className="chip-sub" style={atText(126, 138, 10.5)}>Titre, résumé et plan relus</span>
      <div className="card" style={at(140, 178, 270, 108, { padding: em(16) })}>
        <div className="mk-row" style={{ gap: em(10) }}>
          <Disc icon={FileText} tone="pink" size={36} />
          <div>
            <p className="mk-mut" style={{ fontSize: em(11.5) }}>Rédaction en cours</p>
            <p style={{ fontSize: em(15), fontWeight: 600 }}>Chapitre 3 sur 8</p>
          </div>
        </div>
        <div className="progress" style={{ marginTop: em(14) }}><i style={{ width: "38%" }} /></div>
      </div>
      <span className="chip" style={atText(300, 316, 12.5)}><Tick />Couverture prête</span>
      <span className="chip-sub" style={atText(316, 352, 10.5)}>Modifiable à tout moment</span>
    </Frame>
  );
}

export function LaunchKitCard({ words }: { words: string[] }) {
  // Up to eight words around the card, in three rows, like a wall of logos.
  const spots: [number, number, string?][] = [
    [175, 54, "serif"], [318, 58], [30, 162], [395, 160, "serif"], [225, 390, "serif"], [375, 392], [30, 392], [430, 52],
  ];
  return (
    <Frame width={550} className="st-img">
      <div className="sc sc3" />
      <Orb icon={Image} tone="org" x={52} y={40} size={50} />
      <Orb icon={Megaphone} tone="ink" x={250} y={142} size={48} />
      <Orb icon={Clapperboard} tone="pink" x={150} y={380} size={46} />
      {words.slice(0, spots.length).map((w, i) => {
        const [x, y, look] = spots[i];
        return <span key={w} className={cn("word", look)} style={atText(x, y, look ? 27 : 23)}>{w}</span>;
      })}
      <div className="card" style={at(98, 218, 354, 118, { padding: em(16) })}>
        <p className="mk-row" style={{ fontSize: em(13), color: "rgba(37,23,42,.8)" }}>
          <Disc icon={PenLine} tone="lav" size={22} />La même promesse sur tous vos supports
        </p>
        <div style={{ height: 1, background: "rgba(37,23,42,.08)", margin: `${em(12)} 0` }} />
        <p className="mk-row" style={{ fontSize: em(13), fontWeight: 600 }}>
          <Send style={{ width: em(15), height: em(15) }} />Repris de votre ebook, prêt à publier
        </p>
      </div>
    </Frame>
  );
}

/* ---------------------------------------------------------------- open ebook (800 × 470) */

export function EbookSpread() {
  return (
    <Frame width={800} className="rm-img">
      <div className="spread-bg" />
      <div className="cover-mk" style={at(180, 52, 222, 366, { position: "absolute", boxShadow: "0 1em 3em rgba(37,23,42,.25)", borderRadius: `${em(8)} ${em(2)} ${em(2)} ${em(8)}`, padding: em(22), display: "flex", flexDirection: "column" })}>
        <p style={{ fontSize: em(9), letterSpacing: ".16em", textTransform: "uppercase", opacity: 0.75 }}>Guide pratique</p>
        <p className="cover-t" style={{ fontSize: em(31), marginTop: em(14) }}>Le guide des plats express</p>
        <p style={{ fontSize: em(12), marginTop: em(12), lineHeight: 1.35, opacity: 0.85 }}>30 recettes prêtes en 20 minutes, sans se ruiner</p>
        <p style={{ fontSize: em(10), marginTop: "auto", opacity: 0.7 }}>Format court · 28 pages</p>
      </div>
      <div className="page" style={at(402, 52, 222, 366, { borderRadius: `${em(2)} ${em(8)} ${em(8)} ${em(2)}`, padding: em(22) })}>
        <p className="mk-mut" style={{ fontSize: em(9), letterSpacing: ".14em", textTransform: "uppercase", fontWeight: 600 }}>Chapitre 1</p>
        <p className="page-t" style={{ fontSize: em(21), marginTop: em(8) }}>S’équiper sans se ruiner</p>
        {[100, 92, 96, 70].map((w, i) => <div key={i} className="line" style={{ width: `${w}%`, fontSize: em(16) }} />)}
        <div className="callout" style={{ marginTop: em(16) }}>
          <p style={{ fontSize: em(10), fontWeight: 700, color: "#6C5FD8", letterSpacing: ".06em", textTransform: "uppercase" }}>À retenir</p>
          <div className="line" style={{ width: "94%", marginTop: em(7) }} />
          <div className="line" style={{ width: "62%", marginTop: em(6) }} />
        </div>
        {[98, 88, 54].map((w, i) => <div key={i} className="line" style={{ width: `${w}%` }} />)}
        <p className="mk-mut" style={{ position: "absolute", right: em(20), bottom: em(14), fontSize: em(10) }}>7</p>
      </div>
      <span className="chip" style={atText(108, 330, 14)}><Tick />PDF prêt à vendre</span>
      <span className="chip" style={atText(600, 96, 14)}><Tick />Couverture incluse</span>
    </Frame>
  );
}
