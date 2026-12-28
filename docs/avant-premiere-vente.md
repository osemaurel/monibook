# Avant la première vente

Ce qu'il reste à vérifier **à la main** avant d'encaisser le premier client. Tout le reste
(règles de crédits, idempotence, webhook vérifié, droits d'accès, écrans à 360 px) est
couvert par les tests automatiques et a été vérifié en production le 30/11/2026.

Légende : 🔴 bloquant pour vendre · 🟠 à faire avant d'ouvrir au public · 🟢 recommandé.

---

## 1. Générations réelles

**Rédaction et images : branchées (OpenAI), testées en production le 30/11/2026.** Titres d'ebook,
accroches (4 angles), lot de 4 visuels 9:16, réécriture d'un chapitre et 3 propositions de couverture
ont abouti du premier coup, sans badge « Démonstration ».

- [ ] 🟠 Fixer un plafond de dépenses mensuel sur la clé OpenAI et suivre la consommation chaque semaine.
- [ ] 🟢 Dictée (micro des formulaires) : gratuite pour le créateur, de l'ordre de 0,003 $ la minute
      chez OpenAI (à recouper avec leur page de tarifs) ; bornée à 30 dictées par heure et 150 par jour
      et par compte. Modèle réglable par `OPENAI_TRANSCRIBE_MODEL` (`gpt-4o-mini-transcribe`). Tester
      une dictée sur un vrai téléphone.
- [ ] 🟢 Modèles réglables sans redéploiement, par secrets d'Edge Function (valeurs par défaut entre
      parenthèses) : `OPENAI_TEXT_MODEL` (`gpt-6.2-sol`), `OPENAI_TEXT_EFFORT` (`low`),
      `OPENAI_IMAGE_MODEL` (`gpt-image-2.6-sunburst`), `OPENAI_IMAGE_QUALITY` (`medium`).
- [ ] 🔴 **Voix** (voix off du motion design, clonage) et **vidéo avec présentateur** : encore en
      simulation. Choisir leurs prestataires, écrire les adaptateurs (`_shared/services/voice/`,
      `_shared/services/video/`), ou masquer ces options en attendant.

Coût mesuré par génération (tokens relevés dans les journaux, tarifs publics d'OpenAI, 1 $ ≈ 600 FCFA ;
à recouper avec le tableau de bord OpenAI) :

| Génération | Prix actuel | Coût estimé |
|---|---|---|
| Titres d'ebook | 1 crédit | ≈ 1 FCFA |
| Accroches (4 angles, avec corrections) | 2 crédits | ≈ 20 FCFA |
| Réécriture d'un chapitre (≈ 950 mots) | 3 crédits | ≈ 15 FCFA |
| Couvertures (3 images portrait) | 4 crédits | ≈ 60 FCFA |
| Lot de 4 visuels 9:16 | 6 crédits | ≈ 85 FCFA |
| Ebook standard complet (estimation, 11 chapitres) | 30 crédits | ≈ 250 FCFA |

Saisir ces coûts dans le **simulateur de marge** avant de fixer les prix des packs.

**Veille (publicités et tendances) : branchée (SearchApi, clé `SEARCHAPI_API_KEY`), testée en production
le 01/12/2026.** Source « Service connecté » dans `/admin` ; 200 vraies publicités collectées sur les
4 mots-clés du catalogue (Sénégal, Côte d'Ivoire), créatives copiées dans `ad-creatives`.

- [ ] 🟠 Suivre la consommation SearchApi : environ 3 appels par mot-clé et par jour (24 h entre deux
      collectes, 3 pages au plus), plus 1 appel de tendances par niche et par semaine.
- [ ] 🟠 Choisir des mots-clés que les gens tapent vraiment dans chaque pays : la recherche de la
      bibliothèque publicitaire est large (des publicités sans rapport remontent), et Google n'a souvent
      pas assez de recherches au Sénégal ou en Côte d'Ivoire pour une tendance. La niche reste alors
      « à analyser » (trop peu de recherches) : c'est voulu, jamais un score inventé.

## 2. Paiement SasPay 🔴

- [ ] Compte marchand SasPay validé (KYC) et passé en production.
- [ ] Secrets d'Edge Function (Supabase › Edge Functions › Secrets) :
  - `SASPAY_API_KEY` : `sk_test_…` pour les essais, puis `sk_live_…` ;
  - `SASPAY_WEBHOOK_SECRET` : le secret de signature des webhooks ;
  - `PUBLIC_SITE_URL` : l'adresse définitive du site (sert au retour après paiement et aux liens des e-mails).
- [ ] Dans le tableau de bord SasPay, URL du webhook :
      `https://ujvktlxiqlxoynlbpbtf.supabase.co/functions/v1/payment-webhook`,
      avec les évènements de transaction (réussite, échec, annulation, expiration).
- [ ] Autoriser le mode de frais choisi par l'API : Monibook demande `DEDUCTED`, c'est-à-dire que les frais
      sont retenus sur votre encaissement et que le client paie le prix affiché. Si SasPay refuse, la session
      de paiement ne s'ouvre pas : vous verrez l'erreur dans les journaux de la fonction `payments`.
- [ ] La devise du compte (XOF ou XAF) correspond à celle choisie dans **Offres et barème**.
- [ ] **Paiement en mode test**, de bout en bout, sur un téléphone :
  - [ ] accès payé : l'écran « Paiement en attente » s'affiche, puis l'accès s'active **seulement** à l'arrivée du webhook ;
  - [ ] fermer la page pendant le paiement : l'accès arrive quand même et le reçu part par e-mail ;
  - [ ] paiement annulé, puis paiement expiré : rien n'est crédité, la page de retour le dit ;
  - [ ] pack de crédits : le solde augmente une seule fois, l'historique affiche le nom du pack ;
  - [ ] rejouer le même webhook depuis SasPay : pas de double crédit ;
  - [ ] deux paiements en attente du même montant : chacun est confirmé pour le bon compte.
        Le webhook SasPay ne porte pas d'identifiant de session : Monibook interroge l'API pour chaque
        paiement en attente. Ce point est à confirmer sur de vrais évènements.
- [ ] **Supervision** : « notifications reçues : vérifiées » augmente, « rejetées » reste à 0.
- [ ] Premier paiement **réel** de petit montant, puis test de remboursement depuis SasPay.
- [ ] Procédure de remboursement écrite : rembourser dans SasPay, puis dans Monibook
      **Utilisateurs › Retirer l'accès** ou **Ajuster le solde** (négatif), toujours avec un motif.

Le canal « Paiement en ligne » est déjà réglé sur SasPay. Tant que les deux secrets manquent, aucun
bouton de paiement n'apparaît.

## 3. Offres et prix 🔴

Les prix d'exemple saisis pendant le test ont été retirés : rien n'est en vente.

- [ ] **Administration › Offres et barème** : prix de l'accès, crédits offerts, packs (6 au plus).
- [ ] Avec le **simulateur**, saisir le coût réel de chaque génération chez les prestataires du point 1,
      puis ajuster le barème pour garder la marge visée sur le pack le moins cher.
- [ ] Relire la page publique `/tarifs` : les prix et le coût de chaque génération sont ceux attendus.

## 4. E-mails 🔴

- [ ] Compte d'envoi : domaine d'envoi vérifié (SPF, DKIM, DMARC dans la zone DNS).
- [ ] Secrets d'Edge Function : `RESEND_API_KEY` et `EMAIL_FROM` (par exemple `Monibook <bonjour@votre-domaine>`).
- [ ] Vérifier la réception, hors courrier indésirable, de : bienvenue (accès activé), reçu de paiement,
      réponse du support, alerte de supervision.
- [ ] Avant d'ajouter la clé, vider les e-mails de test qui attendraient encore dans `email_outbox`
      (sans clé, les e-mails attendent au lieu d'être perdus).
- [ ] **Supabase › Authentication** :
  - [ ] SMTP personnalisé : sans lui, Supabase n'envoie que quelques e-mails par heure ;
  - [ ] modèles en français à coller depuis `supabase/templates/` (`confirmation`, `recovery`, `email_change`) ;
  - [ ] Site URL = l'adresse définitive ; Redirect URLs : ajouter `/nouveau-mot-de-passe`.
- [ ] Tester « Mot de passe oublié » jusqu'au bout.

## 5. Légal 🔴

- [ ] **Administration › Services › Identité légale** : raison sociale, forme et capital, siège, RCCM,
      NIF, directeur de la publication, e-mail, téléphone, hébergeur.
- [ ] Faire relire par un juriste les CGV, les mentions légales et la confidentialité
      (textes dans `src/features/public/legal-pages.tsx`). Points à trancher :
  - [ ] prix TTC ou HT, mention de TVA ;
  - [ ] politique de remboursement et délai de réclamation ;
  - [ ] droit applicable et tribunal compétent ;
  - [ ] déclaration à l'autorité de protection des données du pays
        (par exemple l'ARTCI en Côte d'Ivoire ou la CDP au Sénégal).

## 6. Domaine et référencement 🟠

- [ ] Nom de domaine branché sur Vercel, HTTPS actif.
- [ ] Remplacer `monibook.vercel.app` par le domaine définitif dans `index.html` (image de partage),
      `public/robots.txt`, `public/sitemap.xml`, et dans le secret `PUBLIC_SITE_URL`.
- [ ] Soumettre le sitemap dans Google Search Console.

## 7. Comptes et sécurité 🟠

- [ ] Compte de démonstration `demo@monibook.test` : le bloquer ou le supprimer avant l'ouverture
      (il a l'accès et des crédits).
- [ ] Administrateurs : un seul aujourd'hui. Prévoir un second compte, avec un mot de passe fort.
- [ ] Supabase : activer la protection contre les mots de passe divulgués, relire les conseils
      de sécurité et de performance (Advisors), vérifier les sauvegardes (idéalement la restauration à un instant donné).
- [ ] Vercel : aucune variable `VITE_…` ne contient de secret (seules l'URL Supabase et la clé publique y figurent).

## 8. Supervision 🟢

- [ ] **Administration › Supervision** : toutes les tâches planifiées passent, sans échec sur 24 h.
- [ ] Provoquer une alerte (par exemple une génération de test en échec) et vérifier que l'e-mail
      d'alerte arrive aux administrateurs (au plus une fois par heure et par type).

## 9. Répétition générale 🟢

Sur un téléphone Android d'entrée de gamme, en 3G :
inscription → e-mail de confirmation → écran d'accès → paiement → retour → accès actif → projet →
ebook → visuels → vidéo → textes → recharge d'un pack → demande au support → réponse →
notification → mot de passe oublié.
