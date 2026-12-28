# Référence de design

L'interface de Monibook reprend celle de TrendTrack, relevée le 1er décembre 2026 sur un compte d'essai :
disposition, menus adaptés à nos écrans, composants, tailles, police, style des icônes. Seules les
couleurs changent : celles de notre page d'accueil (fond crème, encre, accents lavande). Nom, logo et
illustrations restent les nôtres.

## Réglages (src/index.css)

- Police : Inter. Échelle : `text-micro` 11 px, `text-caption` 12 px, `text-body` 13 px (texte courant,
  aussi `text-sm`), `text-lead` 14 px, `text-lg` 16 px, `text-title` 20 px, `text-stat` 24 px.
- Hauteurs des contrôles : `h-control-xs` 26 px, `-sm` 28 px, `-md` 32 px, `-lg` 36 px.
- Arrondis : 8 px (`rounded-lg`) pour les éléments, 12 px (`rounded-xl`) pour barres de filtres, tableaux
  et menus, 16 px (`rounded-card`) pour cartes et panneaux. Boutons, champs, puces de filtre : pilule.
- Ombres : `shadow-affordance-raised` (bouton secondaire), `shadow-affordance-bordered` (carte, champ),
  `shadow-raised` (onglet actif, menus).
- Couleurs (celles de la page d'accueil) : actions en encre `#181229` (`bg-brand-solid`), accents
  lavande `#8E88F0` (`bg-brand`, points, sélections) et texte lavande `#5B54D6` (`text-brand-ink`),
  cadre et rail sur le fond crème `#FFFBF4` (`bg-canvas`), panneaux blancs, gris chauds pour `muted` et
  les bordures, ombres teintées d'encre. L'accueil connecté reprend le halo pastel de la page publique.
  Thème sombre : noir et gris neutres (cadre presque noir, panneaux `#161616`), actions lavande très
  claire ; jamais de bleu nuit ni de violet en fond.
- `cn` (src/lib/utils.ts) connaît cette échelle : sans lui, `text-caption` et une couleur de texte
  s'annuleraient.
- Icônes : lucide, trait fin, aucune icône de livre (`Book*`, `Library`, `Notebook*`) ni d'étincelle
  (`Sparkle*`, `Wand*`) : l'ebook est un document (`FileText`), lancer une génération c'est `Play`.
- Logo : le M « Lame » (deux lames penchées blanches et un V bleu) sur une tuile nuit `#030828`, dessiné
  une seule fois dans `src/components/brand-mark.tsx` (`BrandMark`, `BrandLogo`) ; `public/favicon.svg`,
  `public/apple-touch-icon.png` et `public/og.png` en sont des copies. Nom en Inter gras, approche -0,025em.
- Boutons sur téléphone : jamais `flex-1` sur un bouton dans une colonne (Safari l'écrase à la hauteur
  du texte) ; empilés, ils prennent `w-full`, côte à côte `sm:flex-1`. Zone de toucher de 32 px au moins.

## Structure

- Rail de 80 px sur le fond crème : Accueil, Niches, Projets, Crédits, Aide (l'entrée active est une
  pastille blanche) ; en bas notifications, thème, compte (menu clair : solde, thème, achat de crédits si
  le paiement est ouvert, administration, aide, déconnexion).
- Contenu dans un panneau blanc arrondi. Les écrans qui ont leur barre d'en-tête et leur panneau latéral
  (`handle: { bare: true }`) : liste des projets (modèle « Dossiers »), projet (modèle « fiche
  boutique »), niches (modèle « Explorateur »). Panneau latéral : `SecondaryPanel`.
- Téléphone : barre du haut (compte, notifications, aide), barre du bas, pages dans un panneau blanc
  sur fond crème ; l'accueil reste sur le fond crème (`canvas`).
- Création d'un projet (`/projets/nouveau`) : plein écran hors du cadre, au style de la page publique
  (`src/components/home-look.ts`, thème clair imposé), une question par écran façon formulaire
  conversationnel : barre de progression, « Question n sur 7 » (niche, nom, public, promesse,
  bénéfices, prix, langue), Entrée pour avancer, « Passer » sur les questions facultatives (seul le
  nom est obligatoire). On répond surtout en touchant : niches au choix (plus « Autre » pour l'écrire,
  et les niches du catalogue qui pré-remplissent les réponses vides), propositions propres à la niche
  pour le public, la promesse et les bénéfices (`new-project/niche-choices.ts`), prix en un geste. Micro
  sur chaque champ de texte (dictée, voir `CLAUDE.md`). Récapitulatif modifiable, brouillon gardé dans
  le navigateur, projet créé à la fin. Angle, appel à l'action, garantie et couverture se complètent
  depuis le projet ; la modification d'un projet garde le formulaire complet.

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
