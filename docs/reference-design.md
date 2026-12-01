# Référence de design

Relevé fait le 1er décembre 2026 sur l'application TrendTrack (compte de
démonstration), qui sert d'inspiration pour l'interface de Monibook. On reprend
la structure et le niveau de finition, pas l'identité : ni logo, ni nom, ni
couleur de marque à l'identique.

TrendTrack est construit comme Monibook (Tailwind v4, jetons à la shadcn) :
l'adaptation passe surtout par nos jetons et quelques composants.

## 1. Jetons relevés

| Rôle | Clair | Sombre |
| --- | --- | --- |
| Fond de page (« canvas ») | `#f7f7f5` (blanc cassé chaud) | `oklch(10.5% 0 0)` |
| Surface (carte, panneau) | blanc | `oklch(20.5% 0 0)` / `#161616` |
| Texte | `oklch(14.5% 0 0)` | `oklch(98.5% 0 0)` |
| Texte secondaire | `oklch(50% 0 0)` | `oklch(70.8% 0 0)` |
| Bordure | `oklch(92.2% 0 0)` | blanc 10 % |
| Barre latérale (rail) | `#161616` dans les deux thèmes | |
| Couleur de marque | vert citron `#bffd04`, texte noir dessus | idem |
| Marque « encre » (bouton plein en clair) | vert foncé `oklch(53.2% .157 136)`, texte blanc | = couleur de marque |
| Succès / alerte / info | `#16a34a` / `#d97706` / `#378add`, avec fonds pâles | |

Point à retenir : la couleur de marque change de rôle selon le thème. En
sombre, bouton citron et texte noir ; en clair, bouton vert foncé et texte
blanc, pour garder le contraste.

- Police : Inter (variable), chiffres en Geist Mono par endroits.
- Tailles : 11 px (étiquettes du rail, titres de section en capitales,
  espacement 0,08 em, graisse 600), 12 px (boutons, libellés), 13 px (texte
  courant, navigation), 16 px graisse 600 (chiffres clés), 24 à 30 px (titres
  de page).
- Arrondis : 16 px pour les cartes et panneaux, 8 px pour les éléments de
  liste et les bandeaux, pilule complète pour boutons, filtres et puces.
- Ombres très légères (`0 1px 2px #0000000f`). La séparation se fait surtout
  par une bordure de 1 px et par le contraste entre la page et la carte.

## 2. Structure de l'écran (bureau)

1. **Rail sombre** à gauche, 80 px : icône et libellé de 11 px dessous. L'entrée
   active est sur un fond légèrement plus clair, l'icône en couleur de marque.
   En bas : notifications (pastille de compteur), thème clair/sombre, avatar.
2. **Panneau secondaire** (232 px, arrondi 16 px) quand une section a des
   sous-pages, par exemple une boutique : retour, sous-pages, groupes titrés en
   petites capitales, compteur aligné à droite de chaque entrée.
3. **Contenu** dans un grand panneau arrondi (16 px) qui « flotte » sur le
   fond, avec une marge de 8 px tout autour.
4. **En-tête de contenu** : identité de l'objet (vignette, nom, lien) à gauche,
   actions en pilules à droite (copier le lien, idées).

## 3. Composants

- **Onglets segmentés** : fond gris, onglet actif en pastille blanche avec une
  ombre légère. Une icône précède chaque libellé. Les onglets verrouillés
  affichent un cadenas.
- **Sous-onglets soulignés** pour le second niveau (Insights, Bibliothèque,
  Classement…).
- **Boutons** : 28 à 32 px de haut, pilule, 12 px. Action principale en couleur
  de marque ; secondaire en contour ; « Voir tout » en petite pilule de marque
  à côté du titre de la carte.
- **Sélecteurs** (période, fréquence) : pilules contour avec chevron.
- **Puces** (niche, pays, plateforme) : pilule contour, icône et texte, puis
  « +2 » quand il y en a trop.
- **Cartes d'indicateurs** : titre de carte en 13 px gris avec icône. Les
  indicateurs servent d'onglets (pastille de couleur, libellé, chiffre en gras,
  variation en vert ou rouge) et pilotent le graphique dessous.
- **Graphiques** : courbe avec aire en dégradé, étiquettes de valeur sur les
  points, une couleur par mesure (vert trafic, bleu dépenses, violet
  publicités). Mini-courbes (sparklines) dans les lignes de tableau.
- **Classements** : médailles or, argent, bronze, puis neutre (1, 2, 3, 4…) sur
  les cartes.
- **Listes en barres** : chaque ligne porte une barre de fond proportionnelle
  à sa part (pages de destination, pays ciblés).
- **Anneau de répartition** avec légende à pastilles (formats).
- **Bandeau d'information** : fond gris pâle, icône « i », texte 13 px, action
  en pilule à droite.
- **État vide** : illustration simple en gris avec un accent de marque, titre,
  une phrase, un bouton.
- **Fil d'activité** : séparateur de date centré, ligne verticale, icône du
  type d'événement, cartes avec vignette, titre, date, métadonnées et bouton
  « Ouvrir ».

## 4. Écrans marquants

- **Accueil** : logo centré, salutation avec le prénom, grande barre de
  recherche, accès à l'historique, puis une rangée de cartes (nouveautés,
  activité récente, dossiers) qui défile horizontalement.
- **Explorateur** : onglets segmentés centrés (Boutiques, Produits,
  Publicités…), recherche, tableau dense à grandes lignes (vignette, puces,
  3 images produits, chiffres avec sous-valeur, mini-courbes, dernières
  créatives).
- **Fiche boutique** : bandeau d'identité (niches, réseaux, note, pixels), deux
  grandes cartes graphiques côte à côte, carrousels « Produits » et
  « Gagnantes » avec flèches, liste d'applications.
- **Détail d'une publicité** : fenêtre en deux volets. À gauche, l'aperçu de la
  publicité sur fond gris, avec une barre d'outils sombre flottante (copier,
  télécharger, enregistrer, précédente, suivante). À droite, des onglets (Détails,
  Boutique, Autres publicités, Texte, Dossiers) et des sections en cartes
  (rang, courbe, couples libellé/valeur avec icônes).
- **Texte d'une publicité** : blocs titrés en petites capitales (TEXTE
  PRINCIPAL, TITRE), avec un bouton copier par bloc.
- **Dossiers** : panneau gauche (filtre, « Nouveau dossier » pleine largeur,
  arborescence, filtre Tous / Privés / Équipe), filtres en pilules à menus,
  tri, état vide.

## 5. Mobile (375 px)

- Plus de rail : une barre du haut avec l'avatar à gauche (il ouvre le menu),
  les notifications et l'aide à droite.
- Les onglets deviennent des icônes : seul l'onglet actif garde son libellé.
- Chaque ligne de tableau devient une carte : puces en haut, trois chiffres
  dans un bloc découpé en trois, image, nom et actions en bas.
- Cartes pleine largeur, empilées.

## 6. Correspondances pour Monibook

| TrendTrack | Monibook |
| --- | --- |
| Rail : Accueil, Explorateur, Brandtracker, Dossiers | Rail : Tableau de bord, Projets, Niches, Concurrence, Support (et Admin pour les admins) |
| Panneau secondaire de la fiche boutique | Panneau d'un projet : Vue d'ensemble, Ebook, Visuels, Vidéos, Textes, Concurrence |
| Cartes indicateurs et courbe | Vue d'ensemble du projet, crédits, supervision admin |
| Tableau de l'explorateur | Niches (score, raisons, tendances) et bibliothèque publicitaire |
| Fenêtre de détail d'une publicité | Analyse d'une publicité, détail d'un visuel ou d'une vidéo |
| Blocs de texte avec copier | Textes de vente (variations, texte choisi) |
| Fil d'activité | Historique des générations et notifications |
| Médailles de classement | Niches les mieux notées, concepts de visuels |
| Bandeau d'information | « Démonstration », coût en crédits avant une action |

À garder de nos règles : tout en français et au vouvoiement, coût affiché avant
chaque génération, pas d'onglet verrouillé ou décoratif (ce qui n'est pas
disponible n'apparaît pas), images légères pour les connexions lentes.
