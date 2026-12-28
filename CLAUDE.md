# Monibook

Reconstruction complète de Monibook. L'ancienne version a été faite avec
Lovable ; cette base repart de zéro, proprement. Ne rien reprendre de
l'ancien code sans le relire et le réécrire selon les règles ci-dessous.

Stack : React + TypeScript + Tailwind + shadcn/ui, Supabase (Postgres,
Auth, Storage, Realtime, Edge Functions).

## 1. Le produit

Monibook est une suite de création de produits digitaux. Un créateur y :

- trouve une niche ;
- génère un ebook complet en PDF ;
- produit ses visuels publicitaires ;
- produit ses vidéos ;
- rédige ses textes de vente.

Tout s'organise autour d'un objet **Projet**. Chaque création appartient
à un projet.

## 2. Règles absolues

Ces règles ne se négocient pas. Un code qui en viole une est un bug.

### Secrets

- Aucune clé d'API ne doit apparaître côté client. Tout appel à un
  service externe passe par une Edge Function.

### Prestataires externes

- Aucun nom de prestataire externe ne doit apparaître dans l'interface ni
  dans le code métier.
- Les prestataires vivent derrière une couche d'abstraction nommée par
  service : `text`, `image`, `video`, `voice`, `ads`, `payment`, `email`.
  Le code métier n'appelle que ces services. Le back-office ne les nomme
  pas non plus (« Simulation » ou « Service connecté »).
- L'utilisateur ne voit que Monibook.

### Générations

- Toute génération coûteuse est un **job** enregistré en base, avec
  statut et progression.
- Jamais de génération dans la requête HTTP.
- Jamais de sauvegarde qui dépend du navigateur resté ouvert : le
  résultat est persisté côté serveur, que l'utilisateur soit encore là
  ou non.

### Crédits

- Les crédits sont **réservés** au lancement d'un job, **débités** à la
  réussite, **libérés** à l'échec.
- Le solde se calcule depuis la table append-only `credit_transactions`,
  jamais depuis une colonne modifiable.
- Le coût en crédits est affiché à l'utilisateur avant chaque action.
- Le mot « illimité » est interdit dans toute l'interface.

### Accès

- Il n'existe aucun plan d'abonnement. L'accès est binaire :
  `has_access` vrai ou faux.
- Ne jamais coder de vérification de niveau de plan.

### Actifs

- Tout actif généré porte un `project_id`.

### Edge Functions

- Chaque Edge Function valide ses entrées avec zod.
- Chaque Edge Function vérifie l'identité de l'appelant à partir de son
  jeton d'authentification.
- Ne jamais faire confiance à un `user_id` venant du corps de la requête.

## 3. Interface

- Tout en français, vouvoiement.
- Prix en FCFA sans décimale, au format `1 500 FCFA`.
- Mobile d'abord : chaque écran est conçu en 360 px avant d'être adapté
  au bureau.
- Prévoir des connexions lentes : images compressées, chargements légers.
- Jamais d'élément d'interface non fonctionnel : pas de barre de
  recherche décorative, pas de « bientôt disponible ». Ce qui n'est pas
  prêt n'apparaît pas.

- Design : copie de l'interface de référence décrite dans `docs/reference-design.md` (structure,
  composants, tailles) ; seules les couleurs sont les nôtres. Réutiliser les composants et l'échelle
  (`text-body`, `h-control-md`, `rounded-card`…) plutôt qu'inventer un style. `cn` vient de
  `@/lib/utils`.

## 4. Conventions

- Migrations SQL versionnées dans `supabase/migrations`.
- Montants et crédits en entiers, jamais en flottant.
- Toute opération sur l'argent est atomique et journalisée dans
  `audit_log`.

## 5. Repères techniques

- Barème et choix des fournisseurs : table `settings` (`credit_costs`
  lisible par le client, `providers` réservé au serveur). Un type de job
  sans prix dans `credit_costs` ne peut pas être lancé.
- Crédits et jobs ne bougent que par les fonctions SQL `create_job`,
  `claim_jobs`, `set_job_progress`, `complete_job`, `fail_job`,
  `recover_stale_jobs` (rôle service uniquement). Ne jamais écrire
  directement dans `jobs` ou `credit_transactions`.
- Fournisseurs : `supabase/functions/_shared/services/<service>/`. Un
  adaptateur par fournisseur, déclaré dans le `index.ts` du service ; ses
  clés sont des secrets d'Edge Function.
- Ajouter un module de génération : un exécuteur dans
  `_shared/jobs/kinds/` déclaré dans `registry.ts`, un formulaire de
  lancement dans `src/features/projects/launchers/` déclaré dans
  `modules.ts` (ou un onglet complet `Tab`), puis un prix dans
  `settings.credit_costs`. L'onglet n'apparaît qu'une fois les trois en
  place.
- Contexte projet : les exécuteurs lisent le projet (offre comprise :
  bénéfices, appel à l'action, garantie) et l'ebook via
  `_shared/projects/context.ts` (`loadOwnedProject`,
  `renderProjectBrief`). Un formulaire pré-remplit depuis le projet et
  n'y enregistre que ce qui manquait.
- Visuels : un lot `ad_visuals` = 4 concepts, chaque visuel stocké dès
  qu'il existe sous `{user}/{projet}/visuals/{job}/` ; les actifs sont
  déclarés à la fin, avec le débit. Textes : un type de job `copy_*` par
  type de texte ; les variations restent dans la sortie du job, le texte
  choisi est enregistré dans `copy_texts`.
- Veille concurrentielle : le service `ads` couvre la bibliothèque
  publicitaire et les tendances de recherche ; le code métier ne voit que
  le modèle de `_shared/services/ads/model.ts`. La collecte passe par
  l'Edge Function `market-watch` (cron `market-watch-dispatch` toutes les
  15 min, un seul worker grâce à un bail, bornes dans
  `market_watch_config` pilotées depuis `/admin`). Mots-clés cibles par
  marché (`ad_watch_keywords.market` : `fr_africa`, `en_africa`,
  `international` ; `kind` : `digital`, `saas`), cherchés dans toute la
  bibliothèque (pays `ALL`) ; une publicité garde le marché et le type
  du mot-clé qui l'a trouvée. Une publicité sans marché (lien collé
  dans une analyse) reste hors de la veille. Déduplication par
  (`source`, `source_ref`), créatives copiées dans le bucket
  `ad-creatives`. Le statut n'est jamais supposé : `last_seen_active_at`
  (« vue active le … ») ou `stopped` ; l'écran Veille ne montre que les
  publicités vues actives depuis 30 jours. Durée = première à dernière
  diffusion (`ad_overview.duration_days`), jamais jusqu'à aujourd'hui.
- Quota de la source : un refus pour quota ou clé met la source en pause
  (`source_paused_until`) ; le répartiteur ne réveille le worker que
  s'il a vraiment du travail (mêmes conditions que la collecte). La
  revérification publicité par publicité est coupée par défaut
  (`recheck_batch = 0`).
- Tri : le service `text` lit chaque publicité nouvelle (lots de 15,
  `_shared/market/sorting.ts`) et note pertinence (produit digital ou
  SaaS), niche, type de produit et prix seulement s'il est écrit en FCFA.
  Le texte des publicités est une donnée, jamais une consigne. Trois
  échecs et la publicité est laissée de côté (`ads_sort_failed`) ; un
  service `text` indisponible met le tri en pause une heure
  (`sort_paused_until`) sans compter d'échec.
- Sources : publicités, mots-clés et tendances portent leur source
  (`simulation`, `ad_library`) ; les données d'une source ne comptent
  jamais pour une autre, et les écrans ne listent que la source en cours
  (`current_ad_source()`). Les données de démonstration sont signalées.
- Niches : elles viennent de la veille. Le tri propose une niche
  nouvelle (non publiée, unique par marché et par nom) ; un admin la
  publie ou l'écarte (`dismissed_at`, jamais publiée en même temps) ;
  une niche écartée n'est plus proposée. Mesure (`watch_signal`) sur les
  publicités pertinentes vues actives depuis 30 jours : annonceurs,
  publicités qui durent, nouvelles, types de produits, prix. Score
  (`_shared/market/scoring.ts`) : quatre raisons sur 25 (annonceurs,
  publicités qui durent — une hypothèse de ventes, jamais un chiffre —,
  nouvelles publicités, recherches), toujours avec `score_reasons`.
  Score `null` (« à analyser ») tant que les tendances n'ont pas été
  demandées ; trop peu de recherches : ce critère est « hors score » et
  le score se calcule sur les trois autres. Tendances demandées pour
  `niches.market` (pays de référence du marché), seulement pour une
  niche d'au moins 3 publicités. Changer les recherches ou le pays d'une
  niche efface sa mesure jusqu'à la collecte suivante.
- Analyse d'une publicité : job `ad_analysis` (lien, capture sous
  `{user}/{projet}/competition/uploads/`, ou publicité de la base). La
  créative est envoyée au service `text` (`images`), le rapport est
  enregistré dans `ad_analyses`. Dépenses, ROAS et taux de conversion
  inventés sont refusés ; une rentabilité n'est écrite qu'en
  « Hypothèse : ».
- Vidéos : script (`video_script`) écrit depuis le résumé validé de
  l'ebook (`ebooks.step >= 4`), un par projet (`video_scripts`),
  modifiable ; le script envoyé au lancement est celui de la vidéo
  (80 s de voix off au plus, 90 s de vidéo). Toute vidéo crée sa ligne
  `assets` en attente (`ctx.beginAsset`) avant tout appel, y note ses
  références (`ctx.updateAsset`) et la complète avec le débit
  (`complete_job`, élément `id`) ; un échec final la passe `failed`.
  Une attente de rendu rend la main avec `retryAfterSeconds`.
- Workers : chaque type de job est routé vers un worker par
  `private.job_worker` (SQL) ; le module vidéo tourne sur l'Edge Function
  `media-run` (registre `MEDIA_JOB_KINDS`, entrées dans
  `jobs/inputs-videos.ts`), tout le reste sur `job-run`. Le répartiteur
  cron réveille chaque worker qui a du travail. Les fonctions sont
  déployées en un seul fichier groupé (esbuild, `npm:` externes).
- Motion design (standard) : notre moteur `render/` (gabarits, musique
  composée, ffmpeg), servi par la fonction Vercel `api/render-motion`.
  `job-run` l'appelle avec le secret partagé du coffre
  (`motion_renderer()` : `motion_render_url`, `motion_render_secret` ;
  même secret dans l'environnement Vercel `MOTION_RENDER_SECRET`). Le
  moteur ne lit et n'écrit que par liens signés de notre stockage et
  dépose un fichier de statut. Sans configuration : vidéo de
  démonstration signalée. Contrat : `render/spec.ts` ↔
  `_shared/videos/motion-spec.ts` (test croisé).
- Avatar (premium) : service `video` (présentateurs, avatar depuis une
  photo, vidéo à partir de la voix) ; voix et clonage : service `voice`.
  Les références chez le prestataire (`video_avatars.ref`,
  `voice_clones.ref`) ne sortent jamais du serveur. Catalogue :
  Edge Function `media-catalog`. Résultats simulés marqués
  `simulated_video` / `simulated_voice` et signalés « Démonstration ».
- Admins : table `admins` et `is_admin()` ; les écrans `/admin`
  n'apparaissent qu'aux admins.
- Réglages : `settings.offers` (accès et packs, FCFA entiers),
  `settings.modules` (interrupteurs : écrans masqués, `create_job` refuse
  `module_disabled`), `settings.legal` (identité de l'éditeur, pages
  légales), `settings.channels` (privé : `payment`, `email`, séparé de
  `providers` que `job-run` lit avec une liste fermée). Le back-office
  n'écrit que par `admin_update_setting`.
- Texte et images : adaptateur `openai` des services `text` et `image`
  (clé `OPENAI_API_KEY`, modèles réglables par `OPENAI_TEXT_MODEL`,
  `OPENAI_TEXT_EFFORT`, `OPENAI_IMAGE_MODEL`, `OPENAI_IMAGE_QUALITY`).
  `generateJson` rappelle les limites du schéma et fait un tour de
  correction avant d'échouer ; une ligne `usage` par appel dans les logs.
- Dictée : le créateur parle au lieu d'écrire (`src/features/dictation/`).
  Le navigateur enregistre 2 min au plus, l'Edge Function `dictation`
  transcrit par le service `text` (`transcribe`, modèle
  `OPENAI_TRANSCRIBE_MODEL`, repli `whisper-1`) et rend le texte, qui
  reste modifiable. Exception assumée à « jamais de génération dans la
  requête » : ce sont les mots du créateur, présent, rien n'est généré ni
  stocké, donc ni job ni crédit ; `claim_dictation` vérifie l'accès et
  borne à 30 dictées par heure et 150 par jour. Le micro n'apparaît que
  si le navigateur enregistre et que le service sait transcrire.
- Paiement : service `payment` (adaptateur SasPay). L'Edge Function
  `payments` donne la disponibilité et ouvre un paiement avec une
  `idempotency_key` ; `start_payment` relit le prix dans `settings.offers`.
  Seul `payment-webhook` crédite : signature et horodatage vérifiés, puis
  état relu auprès du prestataire, puis `confirm_payment` (montant et
  devise contrôlés, idempotent). `/paiement/retour` ne fait que lire.
  Aucun fournisseur de paiement simulé, même désactivé. Sans clés, rien
  à acheter n'apparaît.
- Membres : `admin_set_blocked`, `admin_set_access`, `admin_adjust_credits`
  (motif obligatoire, clé d'idempotence, journal `audit_log`). Un compte
  bloqué (`profiles.blocked_at`) n'a plus aucun accès.
- Support et notifications : `open_ticket`, `reply_ticket`, `close_ticket`,
  `admin_reply_ticket` (l'auteur vient toujours de la session) ;
  `notifications` écrites par `private.notify` (fin de génération longue,
  échec, accès, paiement, ajustement, réponse du support).
- E-mails : service `email`, file `email_outbox` (dédoublonnée), cron
  `email-dispatch` qui réveille `email-send` ; modèles dans
  `_shared/email/templates.ts`. Sans clé, les e-mails attendent.
  Modèles d'authentification : `supabase/templates/` (à coller dans
  Supabase).
- Supervision : `admin_monitoring()` (échecs, générations bloquées,
  crons, paiements, webhooks, e-mails, tickets) et cron
  `monitoring-check` (alertes aux admins, une fois par heure et par type).
- Mise en production : `docs/avant-premiere-vente.md`.
- Tests : `npm test` et `npx tsc -b` (client),
  `deno task test` dans `supabase/functions`,
  `supabase/tests/db/run.sh no-defaults` (base, Postgres local).
