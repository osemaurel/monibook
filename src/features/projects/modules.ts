import type { ComponentType } from "react";
import { CompetitionTab } from "@/features/competition/competition-tab";
import { ANALYSIS_JOB_KIND } from "@/features/competition/config";
import { COPY_JOB_KINDS, COPY_TYPES } from "@/features/copy/config";
import { CopyTab } from "@/features/copy/copy-tab";
import { useCreditCosts } from "@/features/credits/use-credits";
import { type ModuleKey, useModuleSwitches } from "@/features/settings/public-settings";
import { EbookTab } from "@/features/ebook/ebook-tab";
import { WRITE_KINDS } from "@/features/ebook/config";
import { VISUALS_JOB_KIND } from "@/features/visuals/config";
import { VisualsTab } from "@/features/visuals/visuals-tab";
import { MOTION_JOB_KIND } from "@/features/videos/config";
import { VideosTab } from "@/features/videos/videos-tab";
import { EngineTestLauncher } from "./launchers/engine-test-launcher";
import { deliverableRequirement, type LaunchRequirement } from "./readiness";

export interface ProjectModule {
  id: string;
  tabLabel: string;
  jobKind: string;
  /** Switch in the "modules" setting: a module switched off by the back-office disappears. */
  settingKey?: ModuleKey;
  /** What the empty tab announces it will produce. */
  produces: string;
  /** Set when the deliverable is required before the project can be launched. */
  launchRequirement?: LaunchRequirement;
  /** Launch form shown in the generic tab. */
  Launcher?: ComponentType<{ module: ProjectModule }>;
  /** Whole tab content, for modules with their own flow. */
  Tab?: ComponentType<{ module: ProjectModule }>;
}

export const PROJECT_MODULES: ProjectModule[] = [
  {
    id: "ebook",
    tabLabel: "Ebook",
    settingKey: "ebook",
    jobKind: "ebook_titles",
    produces:
      "Un ebook complet en PDF : titre, résumé, plan, chapitres rédigés avec une bible commune, couverture et mise en page soignée.",
    launchRequirement: deliverableRequirement("l'ebook", WRITE_KINDS),
    Tab: EbookTab,
  },
  {
    id: "visuals",
    tabLabel: "Visuels",
    settingKey: "visuals",
    jobKind: VISUALS_JOB_KIND,
    produces:
      "Des visuels publicitaires par lots de 4, au format carré ou vertical, tirés de votre projet et téléchargeables en haute résolution.",
    launchRequirement: deliverableRequirement("les visuels", VISUALS_JOB_KIND),
    Tab: VisualsTab,
  },
  {
    id: "videos",
    tabLabel: "Vidéos",
    settingKey: "videos",
    jobKind: MOTION_JOB_KIND,
    produces:
      "Des vidéos publicitaires en 9:16 ou 16:9, à partir d'un script tiré de votre ebook : motion design animé avec vos visuels, musique et voix off, ou présentateur face caméra. Téléchargeables en HD, sans filigrane.",
    Tab: VideosTab,
  },
  {
    id: "texts",
    tabLabel: "Textes",
    settingKey: "copy",
    jobKind: COPY_TYPES[0].kind,
    produces:
      "Les textes de vente : accroches, publicités Facebook, page de vente, e-mails de lancement, description et légendes, chacun en plusieurs angles.",
    launchRequirement: deliverableRequirement("les textes de vente", COPY_JOB_KINDS),
    Tab: CopyTab,
  },
  {
    id: "competition",
    tabLabel: "Concurrence",
    settingKey: "competition",
    jobKind: ANALYSIS_JOB_KIND,
    produces:
      "L'analyse de publicités concurrentes, créative comprise : produit et audience, angle, promesse, déclencheur, forces et faiblesses, comment vous positionner et les angles qu'elles n'exploitent pas.",
    Tab: CompetitionTab,
  },
  {
    id: "engine-test",
    tabLabel: "Test du moteur",
    jobKind: "engine_test",
    produces: "Une génération de test de 30 secondes qui renvoie un texte, pour vérifier tout le cycle sans frais externes.",
    Launcher: EngineTestLauncher,
  },
];

/**
 * A module appears only when it can really be launched: its screens are built, its price is set and
 * the back-office has not switched it off.
 */
export function useAvailableModules(): { modules: ProjectModule[]; loading: boolean } {
  const costs = useCreditCosts();
  const switches = useModuleSwitches();
  const modules = PROJECT_MODULES.filter((m) =>
    (m.Launcher || m.Tab) && costs.data?.[m.jobKind] !== undefined && (!m.settingKey || switches[m.settingKey])
  );
  return { modules, loading: costs.isPending };
}

export function useLaunchRequirements(): LaunchRequirement[] {
  return useAvailableModules().modules.flatMap((m) => (m.launchRequirement ? [m.launchRequirement] : []));
}
