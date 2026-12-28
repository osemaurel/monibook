// The niches offered as choices when a project is created, each with ready-made answers the creator
// can pick in the next questions. Plain wording, no figures or promises that the product would have
// to prove: the creator adapts them.

export interface NicheChoice {
  id: string;
  label: string;
  audiences: string[];
  promises: string[];
  benefits: string[];
}

export const NICHE_CHOICES: NicheChoice[] = [
  {
    id: "business",
    label: "Entrepreneuriat",
    audiences: [
      "Débutants qui veulent lancer leur première activité",
      "Salariés qui cherchent un revenu en plus",
      "Commerçants qui veulent vendre davantage",
      "Jeunes diplômés qui veulent créer leur emploi",
    ],
    promises: [
      "Lancer votre activité pas à pas, même avec un petit budget",
      "Trouver vos premiers clients",
      "Transformer une idée en activité qui rapporte",
    ],
    benefits: [
      "Une méthode claire, étape par étape",
      "Des exemples adaptés au marché local",
      "Des modèles prêts à utiliser",
      "Des idées d'activités à petit budget",
      "Les erreurs à éviter dès le départ",
    ],
  },
  {
    id: "marketing",
    label: "Marketing digital",
    audiences: [
      "Commerçants qui vendent sur les réseaux sociaux",
      "Créateurs de contenu qui débutent",
      "Petites entreprises sans service marketing",
      "Indépendants qui veulent plus de clients",
    ],
    promises: [
      "Vendre davantage grâce aux réseaux sociaux",
      "Attirer des clients sans gros budget publicitaire",
      "Publier du contenu qui donne envie d'acheter",
    ],
    benefits: [
      "Un calendrier de publications prêt à suivre",
      "Des modèles de messages qui font vendre",
      "Des astuces pour gagner des abonnés",
      "Une méthode simple pour lancer une publicité",
      "Des exemples concrets à reprendre",
    ],
  },
  {
    id: "finance",
    label: "Argent et finances",
    audiences: [
      "Salariés qui n'arrivent pas à épargner",
      "Jeunes qui veulent mieux gérer leur argent",
      "Familles qui veulent préparer l'avenir",
      "Personnes qui veulent sortir de leurs dettes",
    ],
    promises: [
      "Reprendre le contrôle de votre argent",
      "Épargner chaque mois, même avec un petit salaire",
      "Sortir de vos dettes avec un plan simple",
    ],
    benefits: [
      "Un budget simple à tenir",
      "Des astuces pour épargner chaque mois",
      "Un plan pour rembourser ses dettes",
      "Les bases de l'investissement expliquées simplement",
      "Des tableaux prêts à remplir",
    ],
  },
  {
    id: "growth",
    label: "Développement personnel",
    audiences: [
      "Personnes qui manquent de confiance en elles",
      "Jeunes qui cherchent leur voie",
      "Personnes qui remettent tout à plus tard",
      "Femmes qui veulent s'affirmer",
    ],
    promises: [
      "Prendre confiance en vous et oser agir",
      "Passer à l'action et tenir vos objectifs",
      "Trouver votre voie et avancer sereinement",
    ],
    benefits: [
      "Des exercices pratiques pour chaque jour",
      "Une routine simple à mettre en place",
      "Des conseils pour dépasser la peur du regard des autres",
      "Un plan pour fixer et atteindre ses objectifs",
      "Des exemples inspirants",
    ],
  },
  {
    id: "health",
    label: "Santé et bien-être",
    audiences: [
      "Personnes stressées et fatiguées",
      "Personnes qui dorment mal",
      "Adultes qui veulent prendre soin de leur santé",
      "Seniors qui veulent rester en forme",
    ],
    promises: [
      "Retrouver de l'énergie au quotidien",
      "Mieux dormir et moins stresser",
      "Prendre de bonnes habitudes qui durent",
    ],
    benefits: [
      "Des habitudes simples à adopter",
      "Des exercices de relaxation faciles",
      "Des conseils pour manger équilibré",
      "Un programme sur plusieurs semaines",
      "Des astuces adaptées à une vie chargée",
    ],
  },
  {
    id: "weight",
    label: "Perte de poids",
    audiences: [
      "Femmes après une grossesse",
      "Personnes qui ont déjà tout essayé",
      "Hommes qui veulent perdre du ventre",
      "Personnes qui n'ont pas le temps d'aller en salle",
    ],
    promises: [
      "Perdre du poids durablement, sans régime extrême",
      "Retrouver la forme avec des exercices à la maison",
      "Manger mieux sans vous priver",
    ],
    benefits: [
      "Des menus simples avec des produits locaux",
      "Des exercices à faire à la maison",
      "Un programme progressif, semaine après semaine",
      "Des recettes légères et gourmandes",
      "Des conseils pour rester motivé",
    ],
  },
  {
    id: "beauty",
    label: "Beauté et soins",
    audiences: [
      "Femmes qui veulent prendre soin de leur peau",
      "Personnes aux cheveux crépus ou frisés",
      "Femmes qui préfèrent les soins naturels",
      "Débutantes en maquillage",
    ],
    promises: [
      "Une peau éclatante grâce à des soins naturels",
      "Des cheveux forts et en bonne santé",
      "Une routine beauté simple, adaptée à vous",
    ],
    benefits: [
      "Des recettes de soins faits maison",
      "Une routine adaptée à chaque type de peau",
      "Les erreurs qui abîment les cheveux",
      "Des produits naturels faciles à trouver",
      "Des astuces pour dépenser moins en beauté",
    ],
  },
  {
    id: "relationships",
    label: "Couple et relations",
    audiences: [
      "Célibataires qui cherchent une relation sérieuse",
      "Couples qui traversent une période difficile",
      "Jeunes mariés",
      "Personnes qui veulent mieux communiquer",
    ],
    promises: [
      "Construire une relation solide et épanouie",
      "Retrouver la complicité dans votre couple",
      "Attirer la bonne personne",
    ],
    benefits: [
      "Des conseils pour mieux communiquer",
      "Des exercices à faire à deux",
      "Les erreurs qui éloignent l'autre",
      "Des idées pour raviver la flamme",
      "Des situations réelles expliquées",
    ],
  },
  {
    id: "parenting",
    label: "Parentalité",
    audiences: [
      "Jeunes parents",
      "Parents d'adolescents",
      "Parents qui veulent aider leurs enfants à l'école",
      "Mamans qui travaillent",
    ],
    promises: [
      "Élever vos enfants avec sérénité",
      "Aider votre enfant à réussir à l'école",
      "Mieux communiquer avec votre adolescent",
    ],
    benefits: [
      "Des conseils adaptés à chaque âge",
      "Des activités à faire avec ses enfants",
      "Des méthodes pour apaiser les crises",
      "Des routines pour un quotidien plus calme",
      "Des astuces pour les devoirs",
    ],
  },
  {
    id: "cooking",
    label: "Cuisine",
    audiences: [
      "Actifs pressés qui veulent bien manger",
      "Étudiants avec un petit budget",
      "Débutants en cuisine",
      "Personnes qui veulent vendre leurs plats",
    ],
    promises: [
      "Des repas savoureux, prêts en peu de temps",
      "Bien manger avec un petit budget",
      "Cuisiner comme un chef à la maison",
    ],
    benefits: [
      "Des recettes avec les produits du marché",
      "Des listes de courses prêtes",
      "Des astuces pour gagner du temps",
      "Des recettes expliquées pas à pas",
      "Des idées de menus pour la semaine",
    ],
  },
  {
    id: "farming",
    label: "Agriculture et élevage",
    audiences: [
      "Jeunes qui veulent se lancer dans l'agriculture",
      "Éleveurs qui veulent produire davantage",
      "Citadins qui veulent un revenu agricole",
      "Petits producteurs",
    ],
    promises: [
      "Lancer votre exploitation pas à pas",
      "Produire davantage avec les mêmes moyens",
      "Démarrer votre élevage sur de bonnes bases",
    ],
    benefits: [
      "Un calendrier des cultures",
      "Les coûts de départ détaillés",
      "Les erreurs qui font perdre une récolte",
      "Des conseils pour vendre sa production",
      "Des techniques adaptées au climat local",
    ],
  },
  {
    id: "career",
    label: "Emploi et carrière",
    audiences: [
      "Jeunes diplômés qui cherchent un emploi",
      "Salariés qui visent une promotion",
      "Personnes en reconversion",
      "Candidats aux concours",
    ],
    promises: [
      "Décrocher l'emploi que vous visez",
      "Réussir vos entretiens d'embauche",
      "Faire évoluer votre carrière",
    ],
    benefits: [
      "Des modèles de CV et de lettres",
      "Les questions d'entretien et comment y répondre",
      "Des conseils pour se démarquer",
      "Une méthode pour trouver les offres qui ne sont pas publiées",
      "Des exemples de candidatures",
    ],
  },
  {
    id: "faith",
    label: "Foi et spiritualité",
    audiences: [
      "Croyants qui veulent approfondir leur foi",
      "Personnes en quête de sens",
      "Jeunes qui veulent une pratique régulière",
      "Personnes qui traversent une épreuve",
    ],
    promises: [
      "Approfondir votre vie spirituelle au quotidien",
      "Trouver la paix intérieure",
      "Garder une pratique régulière",
    ],
    benefits: [
      "Une méditation pour chaque jour",
      "Des textes inspirants commentés",
      "Une routine spirituelle simple",
      "Des exercices de gratitude",
      "Des réponses aux questions fréquentes",
    ],
  },
  {
    id: "learning",
    label: "Langues et études",
    audiences: [
      "Élèves qui préparent un examen",
      "Étudiants",
      "Adultes qui veulent apprendre l'anglais",
      "Professionnels qui parlent anglais au travail",
    ],
    promises: [
      "Parler anglais avec assurance",
      "Réussir vos examens sans stress",
      "Apprendre plus vite avec une méthode simple",
    ],
    benefits: [
      "Des leçons courtes, une par jour",
      "Des exercices corrigés",
      "Le vocabulaire essentiel",
      "Des fiches de révision",
      "Une méthode pour mémoriser plus vite",
    ],
  },
];

/** The listed niche whose label is the project's niche, if it is one of them. */
export function nicheChoiceOf(niche: string): NicheChoice | null {
  const text = niche.trim().toLowerCase();
  return NICHE_CHOICES.find((choice) => choice.label.toLowerCase() === text) ?? null;
}

/** Prices offered in one tap, in FCFA. */
export const PRICE_CHOICES = [2_000, 3_000, 5_000, 7_500, 10_000, 15_000];
