import { BookOpen, Clapperboard, Compass, ImageIcon, type LucideIcon, PenLine, ScanSearch } from "lucide-react";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-mark";

const FEATURES: { icon: LucideIcon; label: string; detail: string }[] = [
  { icon: Compass, label: "Niches", detail: "Choisies et mesurées" },
  { icon: BookOpen, label: "Ebook", detail: "Complet, en PDF" },
  { icon: ImageIcon, label: "Visuels", detail: "Par lots de 4" },
  { icon: Clapperboard, label: "Vidéos", detail: "Motion et présentateur" },
  { icon: PenLine, label: "Textes de vente", detail: "Plusieurs angles" },
  { icon: ScanSearch, label: "Concurrence", detail: "Publicités analysées" },
];

/**
 * Frame shared by the sign-in and sign-up screens: always dark, the form on the left, on large screens
 * a panel of what Monibook makes on the right.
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
  return (
    <main className="dark flex min-h-dvh items-center justify-center bg-canvas px-4 py-6 text-foreground sm:px-8 sm:py-8">
      <div className="relative w-[clamp(20rem,94vw,90rem)] max-w-full pt-12">
        <div className="absolute top-0 left-1/2 flex -translate-x-1/2">
          <BrandLogo className="text-[17px]" />
        </div>
        <div className="grid min-h-[min(52rem,calc(100dvh-8rem))] w-full gap-4 rounded-[32px] bg-secondary p-4 lg:grid-cols-2">
          <div className="flex min-h-0 flex-col px-4 py-10 sm:px-10">
            <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 [&_[data-slot=button]]:rounded-lg [&_[data-slot=input]]:h-10 [&_[data-slot=input]]:rounded-lg [&_button[type=submit]]:w-full">
              <div className="flex flex-col gap-1.5">
                <h1 className="text-lg font-semibold">{title}</h1>
                <p className="text-body text-muted-foreground">{description}</p>
              </div>
              {children}
              {footer && <div className="text-center text-body text-muted-foreground">{footer}</div>}
            </div>
          </div>
          <section className="relative hidden overflow-hidden rounded-3xl bg-background lg:flex">
            <div
              className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(rgb(255_255_255/0.22)_1px,transparent_1px)] [background-size:6px_6px]"
              aria-hidden
            />
            <div className="relative z-10 flex flex-1 flex-col justify-center gap-8 p-8">
              <h2 className="max-w-[18ch] text-[36px] leading-[1.15] font-semibold text-balance">
                {panelTitle}
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {FEATURES.map(({ icon: Icon, label, detail }) => (
                  <div key={label} className="flex flex-col gap-2 rounded-2xl border bg-card/80 p-4 backdrop-blur-sm">
                    <Icon className="size-4 text-brand-ink" aria-hidden />
                    <span className="flex flex-col">
                      <span className="text-lead font-semibold">{label}</span>
                      <span className="text-caption text-muted-foreground">{detail}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
