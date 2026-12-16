import { Clapperboard, Compass, FileText, ImageIcon, type LucideIcon, PenLine, Search } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { BrandLogo } from "@/components/brand-mark";
import { type ModuleKey, useModuleSwitches } from "@/features/settings/public-settings";
import { useImposeTheme } from "@/lib/forced-theme";

/** What Monibook makes, in the words of the home page; a module that is switched off is not listed. */
const TOOLS: { module: ModuleKey; icon: LucideIcon; label: string; detail: string; tone: string }[] = [
  { module: "niches", icon: Compass, label: "Trouver votre niche", detail: "Évaluée sur la demande et la concurrence", tone: "#C9C6FF, #8E88F0" },
  { module: "ebook", icon: FileText, label: "Écrire votre ebook", detail: "Un PDF prêt à vendre, couverture comprise", tone: "#C6A8EC, #F7655F" },
  { module: "visuals", icon: ImageIcon, label: "Créer vos visuels", detail: "4 concepts par lot, carré et vertical", tone: "#FFC768, #FF8A3A" },
  { module: "videos", icon: Clapperboard, label: "Produire vos vidéos", detail: "Motion design ou présentateur", tone: "#CFE0F8, #A391EC" },
  { module: "copy", icon: PenLine, label: "Rédiger vos textes de vente", detail: "Accroches, page de vente et e-mails", tone: "#D8CB86, #9F9658" },
  { module: "competition", icon: Search, label: "Analyser une pub concurrente", detail: "Depuis un lien ou une capture", tone: "#2E2650, #181229" },
];

/** The home page palette, given to the shared form components through their tokens. */
const PALETTE = {
  "--background": "#ffffff",
  "--foreground": "#181229",
  "--muted-foreground": "#6E6573",
  "--border": "rgba(37, 23, 42, 0.1)",
  "--input": "rgba(37, 23, 42, 0.14)",
  "--ring": "#8E88F0",
  "--secondary": "#F7F1F0",
  "--muted": "#F7F1F0",
  "--brand-solid": "#181229",
  "--brand-solid-hover": "#2E2650",
  "--brand-solid-foreground": "#ffffff",
  "--brand-ink": "#181229",
} as CSSProperties;

/** The pastel glow of the home page hero, behind the side panel. */
const PANEL_GLOW = [
  "radial-gradient(60% 45% at 0% 100%, rgba(255,136,30,.55), rgba(255,136,30,0))",
  "radial-gradient(55% 40% at 100% 100%, rgba(158,150,255,.7), rgba(158,150,255,0))",
  "radial-gradient(50% 35% at 100% 0%, rgba(191,217,245,.85), rgba(191,217,245,0))",
  "radial-gradient(45% 35% at 0% 0%, rgba(216,203,134,.55), rgba(216,203,134,0))",
  "linear-gradient(180deg, #FFFFFF, #FBF6EF)",
].join(", ");

/**
 * Frame shared by the sign-in, sign-up and password screens, in the look of the home page: cream background,
 * the form on the left and, on large screens, a pastel panel of what Monibook makes on the right.
 */
export function AuthLayout({
  title = "Bon retour parmi nous",
  panelTitle = "Bon retour. Vos projets vous attendent.",
  description,
  children,
  footer,
}: {
  title?: string;
  panelTitle?: string;
  description: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  // These screens keep the light look of the home page, whatever theme was last chosen in the app.
  useImposeTheme("light");
  const switches = useModuleSwitches();
  const tools = TOOLS.filter((tool) => switches[tool.module]);

  return (
    <main
      style={PALETTE}
      className="flex min-h-dvh flex-col bg-[#FFFBF4] px-4 pt-4 pb-6 text-[#181229] tracking-[-0.03em] sm:px-6 lg:pb-6"
    >
      <header className="flex h-12 items-center">
        <Link to="/" aria-label="Monibook, accueil" className="rounded-lg">
          <BrandLogo className="text-[18px]" />
        </Link>
      </header>

      <div className="grid flex-1 gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="flex flex-col justify-center py-8 lg:py-10">
          <div className="mx-auto flex w-full max-w-[400px] flex-col gap-7 [&_[data-slot=button]]:h-12 [&_[data-slot=button]]:rounded-xl [&_[data-slot=button]]:text-[16px] [&_[data-slot=button]]:font-medium [&_[data-slot=field-label]]:text-[14px] [&_[data-slot=field-label]]:font-medium [&_[data-slot=input]]:h-12 [&_[data-slot=input]]:rounded-xl [&_[data-slot=input]]:px-4 [&_[data-slot=input]]:text-[16px] [&_[data-slot=input]]:shadow-none [&_button[type=submit]]:w-full">
            <div className="flex flex-col gap-2">
              <h1 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.06em] text-balance sm:text-[40px]">
                {title}
              </h1>
              <p className="text-[16px] leading-[1.5] text-[#6E6573]">{description}</p>
            </div>
            {children}
            {footer && <div className="text-center text-[15px] text-[#6E6573]">{footer}</div>}
          </div>
        </div>

        <section
          className="relative hidden overflow-hidden rounded-[30px] shadow-[inset_0_0_0_1px_rgba(37,23,42,0.06)] lg:flex"
          style={{ background: PANEL_GLOW }}
          aria-label="Ce que vous créez avec Monibook"
        >
          <div className="relative flex flex-1 flex-col justify-center gap-8 p-10 xl:p-14">
            <h2 className="max-w-[16ch] text-[44px] leading-[1.08] font-semibold tracking-[-0.06em] text-balance">
              {panelTitle}
            </h2>
            {tools.length > 0 && (
              <ul className="flex max-w-[460px] flex-col gap-2.5">
                {tools.map(({ module, icon: Icon, label, detail, tone }) => (
                  <li
                    key={module}
                    className="flex items-center gap-3.5 rounded-2xl bg-white/85 p-3.5 shadow-[0_0_0_1px_rgba(37,23,42,0.05),0_6px_22px_rgba(37,23,42,0.08)] backdrop-blur-sm"
                  >
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ background: `linear-gradient(135deg, ${tone})` }}
                    >
                      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[16px] leading-tight font-semibold">{label}</span>
                      <span className="text-[14px] leading-snug text-[#6E6573]">{detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
