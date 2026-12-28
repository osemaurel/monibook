import { useEffect, useRef } from "react";
import { useLegal, useModuleSwitches, useOffers } from "@/features/settings/public-settings";
import { useEntranceAnimations } from "./landing/motion";
import { Compare, EbookShowcase, Faq, FinalCta, Footer, Mission, Steps } from "./landing/sections-bottom";
import { Features, Hero, Hooks, Nav, Promises, Topics } from "./landing/sections-top";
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
        <Hooks switches={switches} />
        <Promises />
        <Steps switches={switches} />
        <Compare />
        <Mission />
        {switches.ebook && <EbookShowcase />}
        <Faq switches={switches} offers={offers} />
        <FinalCta offers={offers} switches={switches} />
      </main>
      <Footer legal={legal} offers={offers} />
    </div>
  );
}
