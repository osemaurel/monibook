import { useEffect, useRef } from "react";
import { useLegal, useModuleSwitches, useOffers } from "@/features/settings/public-settings";
import { useEntranceAnimations } from "./landing/motion";
import { Compare, EbookShowcase, Faq, FinalCta, Footer, Mission, Steps, Tools } from "./landing/sections-bottom";
import { Deliverables, Features, Hero, Nav, Promises, Topics, Workspace } from "./landing/sections-top";
import { usePageMeta } from "./public-layout";
import "./landing/landing.css";

/** Smooth anchor scrolling while the page is shown, and a jump to the section named in the address (/#etapes). */
function useAnchors() {
  useEffect(() => {
    const html = document.documentElement;
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = "smooth";
    const id = decodeURIComponent(window.location.hash.slice(1));
    const frame = id ? requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()) : 0;
    return () => {
      cancelAnimationFrame(frame);
      html.style.scrollBehavior = previous;
    };
  }, []);
}

/**
 * The home page for visitors who are not signed in. Drawings are HTML and CSS (no photos), so the page stays
 * light on a slow connection. Only the modules that are switched on are advertised, and a price appears only
 * once the offers are configured.
 */
export function LandingPage() {
  usePageMeta("Monibook · Créez et vendez vos produits digitaux");
  const switches = useModuleSwitches();
  const offers = useOffers().data ?? null;
  const legal = useLegal().data ?? {};
  const root = useRef<HTMLDivElement>(null);
  useEntranceAnimations(root);
  useAnchors();

  return (
    <div className="lp" ref={root}>
      <Nav />
      <main>
        <Hero />
        <Topics />
        <Features switches={switches} />
        <Workspace />
        <Deliverables switches={switches} />
        <Promises />
        <Steps switches={switches} />
        <Compare />
        <Mission />
        {switches.ebook && <EbookShowcase />}
        <Tools switches={switches} />
        <FinalCta offers={offers} switches={switches} />
        <Faq switches={switches} offers={offers} />
      </main>
      <Footer legal={legal} offers={offers} />
    </div>
  );
}
