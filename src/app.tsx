import { ArrowLeft, PauseCircle, RotateCw, SearchX, WifiOff } from "lucide-react";
import { lazy, Suspense } from "react";
import { createBrowserRouter, isRouteErrorResponse, Link, Outlet, useRouteError } from "react-router";
import type { RouteHandle } from "@/components/app-shell";
import { StatusScreen } from "@/components/creation-kit";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Button } from "@/components/ui/button";
import { FullScreenLoader, RequireAccess, RequireAuth } from "@/features/auth/guards";
import { type ModuleKey, useModuleSwitches } from "@/features/settings/public-settings";

// The member frame is fetched only once it is shown. A route `lazy` would be fetched as soon as "/" matches,
// so also for visitors, who get the home page there instead.
const AppShell = lazy(async () => ({ default: (await import("@/components/app-shell")).AppShell }));

function AppFrame() {
  return <Suspense fallback={<FullScreenLoader />}><AppShell /></Suspense>;
}

/** Screens laid out on the full width of the panel. */
const WIDE: RouteHandle = { wide: true };
/** The home page, on the whole width. */
const HOME: RouteHandle = { wide: true };
/** Screens with their own header bar and side panel. */
const BARE: RouteHandle = { bare: true };

function BackHome() {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link to="/"><ArrowLeft data-icon="inline-start" /> Retour à l'accueil</Link>
    </Button>
  );
}

function NotFound() {
  return (
    <StatusScreen image={ILLUSTRATIONS.niches} title="Cette page n'existe pas." action={<BackHome />}>
      Le lien est peut-être incomplet, ou la page a été déplacée.
    </StatusScreen>
  );
}

/** A service switched off in the back-office: its screens are closed too, not only its buttons. */
function RequireModule({ module }: { module: ModuleKey }) {
  const switches = useModuleSwitches();
  if (!switches[module]) {
    return (
      <StatusScreen icon={PauseCircle} title="Ce service est momentanément indisponible." action={<BackHome />}>
        Vos créations déjà terminées restent dans vos projets.
      </StatusScreen>
    );
  }
  return <Outlet />;
}

/** Shown when a screen fails to load (connection lost, or a new version was deployed meanwhile). */
function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="grid min-h-dvh place-items-center bg-background">
      <StatusScreen
        icon={notFound ? SearchX : WifiOff}
        title={notFound ? "Cette page n'existe pas." : "Cette page n'a pas pu être chargée."}
        action={
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
            <RotateCw data-icon="inline-start" /> Recharger la page
          </Button>
        }
      >
        {!notFound && "Vérifiez votre connexion puis rechargez la page."}
      </StatusScreen>
    </div>
  );
}

// Screens are downloaded on demand to keep the first load light on slow connections: the home page
// for visitors does not download the member frames (menus, sidebar) or the sign-in screen.
export const router = createBrowserRouter([
  {
    path: "/connexion",
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import("@/features/auth/login-page")).LoginPage }),
  },
  {
    path: "/inscription",
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import("@/features/auth/signup-page")).SignupPage }),
  },
  {
    path: "/mot-de-passe-oublie",
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import("@/features/auth/password-reset-pages")).ForgotPasswordPage }),
  },
  {
    path: "/nouveau-mot-de-passe",
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import("@/features/auth/password-reset-pages")).NewPasswordPage }),
  },
  // Public pages, signed in or not.
  {
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import("@/features/public/public-layout")).PublicLayout }),
    children: [
      {
        path: "/tarifs",
        lazy: async () => ({ Component: (await import("@/features/public/pricing-page")).PricingPage }),
      },
      {
        path: "/cgv",
        lazy: async () => ({ Component: (await import("@/features/public/legal-pages")).TermsPage }),
      },
      {
        path: "/mentions-legales",
        lazy: async () => ({ Component: (await import("@/features/public/legal-pages")).LegalNoticePage }),
      },
      {
        path: "/confidentialite",
        lazy: async () => ({ Component: (await import("@/features/public/legal-pages")).PrivacyPage }),
      },
    ],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [{
      // Reached with or without access: help, and the return from the payment page.
      lazy: async () => ({ Component: (await import("@/components/member-shell")).MemberShell }),
      children: [
        {
          path: "paiement/retour",
          lazy: async () => ({ Component: (await import("@/features/payments/payment-return-page")).PaymentReturnPage }),
        },
        {
          path: "support",
          lazy: async () => ({ Component: (await import("@/features/support/support-pages")).SupportPage }),
        },
        {
          path: "support/:ticketId",
          lazy: async () => ({ Component: (await import("@/features/support/support-pages")).TicketPage }),
        },
      ],
    }, {
      element: <RequireAccess />,
      children: [{
        // Creating a project: one question per screen, full screen, in the look of the home page.
        path: "projets/nouveau",
        lazy: async () => ({ Component: (await import("@/features/projects/new-project/new-project-flow")).NewProjectFlow }),
      }, {
        element: <AppFrame />,
        children: [
          {
            index: true,
            handle: HOME,
            lazy: async () => ({ Component: (await import("@/features/dashboard/dashboard-page")).DashboardPage }),
          },
          {
            path: "projets",
            handle: BARE,
            lazy: async () => ({ Component: (await import("@/features/projects/projects-page")).ProjectsPage }),
          },
          {
            path: "projets/:projectId",
            handle: BARE,
            lazy: async () => ({ Component: (await import("@/features/projects/project-context")).ProjectProvider }),
            children: [
              {
                index: true,
                lazy: async () => ({ Component: (await import("@/features/projects/project-page")).ProjectPage }),
              },
              {
                path: "modifier",
                lazy: async () => ({
                  Component: (await import("@/features/projects/project-edit-pages")).EditProjectPage,
                }),
              },
              {
                element: <RequireModule module="ebook" />,
                children: [
                  {
                    path: "ebook",
                    lazy: async () => ({ Component: (await import("@/features/ebook/ebook-page")).EbookPage }),
                  },
                ],
              },
              {
                element: <RequireModule module="visuals" />,
                children: [
                  {
                    path: "visuels",
                    lazy: async () => ({ Component: (await import("@/features/visuals/visuals-page")).VisualsPage }),
                  },
                ],
              },
              {
                element: <RequireModule module="videos" />,
                children: [
                  {
                    path: "videos",
                    lazy: async () => ({ Component: (await import("@/features/videos/videos-page")).VideosPage }),
                  },
                ],
              },
              {
                element: <RequireModule module="copy" />,
                children: [
                  {
                    path: "textes",
                    lazy: async () => ({ Component: (await import("@/features/copy/copy-page")).CopyPage }),
                  },
                ],
              },
              {
                element: <RequireModule module="competition" />,
                children: [
                  {
                    path: "concurrence",
                    lazy: async () => ({
                      Component: (await import("@/features/competition/competition-page")).CompetitionPage,
                    }),
                  },
                ],
              },
              {
                path: "generations/:jobId",
                lazy: async () => ({ Component: (await import("@/features/jobs/job-page")).JobPage }),
              },
            ],
          },
          {
            element: <RequireModule module="niches" />,
            children: [
              {
                path: "niches",
                handle: WIDE,
                lazy: async () => ({ Component: (await import("@/features/niches/niches-page")).NichesPage }),
              },
              {
                path: "niches/:nicheId",
                handle: WIDE,
                lazy: async () => ({ Component: (await import("@/features/niches/niche-page")).NichePage }),
              },
            ],
          },
          {
            element: <RequireModule module="competition" />,
            children: [
              {
                path: "veille",
                handle: WIDE,
                lazy: async () => ({ Component: (await import("@/features/watch/watch-page")).WatchPage }),
              },
              {
                path: "veille/:adId",
                handle: WIDE,
                lazy: async () => ({ Component: (await import("@/features/watch/ad-page")).AdPage }),
              },
            ],
          },
          {
            path: "notifications",
            lazy: async () => ({ Component: (await import("@/features/notifications/notifications-page")).NotificationsPage }),
          },
          {
            path: "admin",
            handle: WIDE,
            lazy: async () => ({ Component: (await import("@/features/admin/admin-page")).AdminPage }),
          },
          {
            path: "credits",
            lazy: async () => ({ Component: (await import("@/features/credits/credit-history-page")).CreditHistoryPage }),
          },
          { path: "*", element: <NotFound /> },
        ],
      }],
    }],
  },
]);
