# Référence de design

L'interface de Monibook reprend celle de TrendTrack, relevée le 1er décembre 2026 sur un compte d'essai :
disposition, menus adaptés à nos écrans, composants, tailles, police. Depuis le 28 décembre 2026, les
boutons, les cadres, les champs et la couleur du cadre de navigation suivent l'administration de
Shopify (relevée sur un compte d'essai), en bleu là où elle est verte. Couleurs : notre palette de
base (blanc, gris neutres, bleu électrique pour les accents, boutons noirs). Nom, logo et illustrations
restent les nôtres. Page publique, connexion et inscription gardent leur style ; la création d'un projet
suit l'interface.

## Réglages (src/index.css)

- Police : Inter. Échelle : `text-micro` 11 px, `text-caption` 12 px, `text-body` 13 px (texte courant,
  aussi `text-sm`), `text-lead` 14 px, `text-lg` 16 px, `text-title` 20 px, `text-stat` 24 px.
- Hauteurs des contrôles : `h-control-xs` 26 px, `-sm` 28 px, `-md` 32 px, `-lg` 36 px.
- Arrondis : 8 px (`rounded-lg`) pour les petits éléments, 12 px (`rounded-xl`) pour champs, barres de
  filtres, tableaux et menus, 20 px (`rounded-card`) pour cartes et panneaux. Boutons et puces : pilule.
- Boutons : principal noir `#0f121e` (`bg-brand-solid`) éclairé en haut (`--brand-solid-sheen`) avec une
  ombre dessous ; secondaire blanc à fin contour gris (`shadow-affordance-raised`). Texte 13 px demi-gras.
  Jamais de bouton bleu : le bleu reste aux accents.
- Cadres : blancs, contour gris très clair, ombre très douce (`shadow-card`) ; zones internes en gris
  neutre `#f7f7f7` (`bg-muted`) ; en-têtes de tableau gris. Titres de cadre en noir demi-gras.
- Couleurs : bleu électrique `#0a6eff` pour les accents (`bg-brand`, sélections, anneau de focus) et
  `#0a5ce0` pour le texte bleu (`text-brand-ink`), gris neutres, texte `#0f121e`. Cadre de navigation
  (rail, barres du téléphone, marge autour des pages) noir avec un dégradé bleu qui monte du bas à
  gauche (`frame-surface`, jetons `--frame-*`). Thème sombre : panneaux sombres, boutons clairs.
- La connexion et l'inscription posent leur palette et leurs boutons plats par
  `HOME_PALETTE` (`src/components/home-look.ts`) : un nouveau jeton de relief s'y neutralise aussi.
- `cn` (src/lib/utils.ts) connaît cette échelle : sans lui, `text-caption` et une couleur de texte
  s'annuleraient.
- Icônes : lucide, trait de 1,5 px constant quelle que soit la taille (réglé dans `index.css`), aucune icône de livre (`Book*`, `Library`, `Notebook*`) ni d'étincelle
  (`Sparkle*`, `Wand*`) : l'ebook est un document (`FileText`), lancer une génération c'est `Play`.
- Logo : le M « Lame » (deux lames penchées blanches et un V bleu) sur une tuile nuit `#030828`, dessiné
  une seule fois dans `src/components/brand-mark.tsx` (`BrandMark`, `BrandLogo`) ; `public/favicon.svg`,
  `public/apple-touch-icon.png` et `public/og.png` en sont des copies. Nom en Inter gras, approche -0,025em.
- Boutons sur téléphone : jamais `flex-1` sur un bouton dans une colonne (Safari l'écrase à la hauteur
  du texte) ; empilés, ils prennent `w-full`, côte à côte `sm:flex-1`. Zone de toucher de 32 px au moins.

## Structure

- Rail de 80 px sur le cadre noir : Accueil, Niches, Projets, Crédits, Aide (l'entrée active est une
  pastille gris foncé, icône pleine bleue, texte blanc) ; en bas notifications, thème, compte (menu clair : solde, thème, achat de crédits si
  le paiement est ouvert, administration, aide, déconnexion).
- Contenu dans un panneau blanc arrondi posé sur le cadre noir. Les écrans qui ont leur barre d'en-tête et leur panneau latéral
  (`handle: { bare: true }`) : liste des projets (modèle « Dossiers »), projet (modèle « fiche
  boutique »), niches (modèle « Explorateur »). Panneau latéral : `SecondaryPanel`, blanc comme la page.
- Téléphone : barres du haut et du bas noires (dégradé bleu en bas), pages dans un panneau blanc arrondi,
  l'accueil compris.
- Accueil : quatre cartes au modèle de l'accueil Shopify (Projets, Générations en cours, Niches,
  Crédits) : une image, un titre, une ligne d'information à jour, un bouton secondaire blanc.
- Images : objets qui flottent sur un fond gris clair, notre bleu en accent, sans texte ni logo. Fichiers
  dans `src/assets/illustrations/`, déclarés dans `src/components/illustrations.ts`, affichés par
  `Illustration` (`src/components/illustration.tsx`, chargement différé, `alt` vide). WebP de quelques
  Ko en deux largeurs : 16:9 (320 et 640 px) pour les cartes et les écrans vides, 21:9 (480 et 960 px)
  pour les cartes des modules du projet. Elles figurent sur : les cartes de l'accueil, les cartes des
  modules de la vue d'ensemble d'un projet (l'image, le titre, ce que le module produit, le bouton),
  les listes vides (`EmptyState` : projets, vidéos, notifications, demandes au support, historique des
  crédits, niches), la page introuvable (`StatusScreen` accepte `image`), l'attente d'accès et le
  paiement confirmé. Une nouvelle image suit le même style.
- Écrans de création d'un module (modèle : Visuels) : une seule boîte de création, sans icône dans
  les titres ni boîte dans la boîte. Les choix courts en pastilles (`ChoicePill`), avec à côté du
  libellé ce que signifie le choix en cours ; les textes repris du projet en résumé de quelques lignes,
  « Modifier » ouvre les champs (ouverts d'office s'il en manque un) ; l'option facultative en une
  ligne ; en bas, le coût et le bouton. Les résultats dessous, sans cadre : une ligne de repères, la
  progression en cours (barre, étape, emplacements gris), puis les créations.
- Création d'un projet (`/projets/nouveau`) : plein écran hors du cadre, fond blanc (thème clair
  imposé), avec la police, l'échelle, les champs, les boutons, les cadres et les icônes de l'interface
  (accent bleu pour la progression et la langue choisie), une question par écran façon formulaire
  conversationnel : barre de progression, « Question n sur 7 » (niche, nom, public, promesse,
  bénéfices, prix, langue), Entrée pour avancer, « Passer » sur les questions facultatives (seul le
  nom est obligatoire). Écran dépouillé : une phrase d'aide courte, aucune proposition toute faite.
  Niche dans une liste déroulante (niches du catalogue d'abord, qui lient le projet sans rien
  pré-remplir, puis `new-project/niche-choices.ts`, puis « Autre » qui ouvre un champ). Prix tapé
  librement. Micro sur chaque champ de texte (dictée, voir `CLAUDE.md`). Récapitulatif modifiable,
  brouillon gardé dans le navigateur, projet créé à la fin. Angle, appel à l'action, garantie et
  couverture se complètent depuis le projet ; la modification d'un projet garde le formulaire complet.

## Correspondances

| Référence | Monibook |
| --- | --- |
| Accueil (bienvenue, recherche, cartes) | Accueil : recherche de projets et de niches, cartes Projets, Activité, Niches, Crédits |
| Dossiers | Projets |
| Fiche boutique (panneau, en-tête, bandeau, cartes) | Projet : modules, compteurs de créations |
| Explorateur (tableau dense) | Niches |
| Bibliothèque de publicités | Cartes de publicité (niche, concurrence) |
| Onglet « Ad copy » | Textes de vente : blocs titrés en petites capitales, bouton copier |
| Fil d'activité | Notifications |
| Page de connexion | Connexion, inscription, mot de passe |

Nos règles restent prioritaires : français et vouvoiement, coût affiché avant chaque génération, rien de
verrouillé ni de décoratif (la recherche de l'accueil fonctionne, les onglets inutilisables
n'apparaissent pas).
