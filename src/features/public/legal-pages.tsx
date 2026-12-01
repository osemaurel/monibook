import type { ReactNode } from "react";
import { Link } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { LEGAL_FIELDS, type Legal, type LegalKey, useLegal } from "@/features/settings/public-settings";
import { usePageMeta } from "./public-layout";

// Texts to be reviewed by a lawyer before the first sale. The publisher's identity comes from the
// "legal" setting, filled in the back-office: only the filled fields are shown.

function Article({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="flex flex-col gap-6 rounded-[24px] border bg-background p-6 text-body leading-relaxed sm:p-10 [&_h2]:text-lead [&_h2]:font-semibold [&_p]:text-muted-foreground [&_li]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_section]:flex [&_section]:flex-col [&_section]:gap-2">
      <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{title}</h1>
      {children}
    </article>
  );
}

function Identity({ legal, fields }: { legal: Legal; fields: LegalKey[] }) {
  const rows = LEGAL_FIELDS.filter(({ key }) => fields.includes(key) && legal[key]);
  if (rows.length === 0) return null;
  return (
    <dl className="grid gap-x-4 gap-y-1 rounded-xl border bg-muted/40 p-4 sm:grid-cols-[auto_1fr]">
      {rows.map(({ key, label }) => (
        <div key={key} className="contents">
          <dt className="font-medium">{label}</dt>
          <dd className="mb-2 text-muted-foreground [overflow-wrap:anywhere] sm:mb-0">
            {key === "email" ? <a href={`mailto:${legal[key]}`} className="underline underline-offset-4">{legal[key]}</a> : legal[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function useLegalOrSkeleton() {
  const legal = useLegal();
  return { legal: legal.data ?? {}, loading: legal.isPending };
}

function Contact({ legal }: { legal: Legal }) {
  return (
    <>
      depuis la page <Link to="/support" className="underline underline-offset-4">Aide et support</Link> de votre espace
      {legal.email && (
        <>
          {" "}ou par e-mail à <a href={`mailto:${legal.email}`} className="underline underline-offset-4">{legal.email}</a>
        </>
      )}
    </>
  );
}

export function LegalNoticePage() {
  usePageMeta("Mentions légales · Monibook");
  const { legal, loading } = useLegalOrSkeleton();
  return (
    <Article title="Mentions légales">
      <section>
        <h2>Éditeur du site</h2>
        <p>Le site Monibook est édité par :</p>
        {loading ? <Skeleton className="h-32 w-full" /> : (
          <Identity legal={legal} fields={["company", "legal_form", "address", "registration", "tax_id", "email", "phone"]} />
        )}
      </section>
      <section>
        <h2>Directeur de la publication</h2>
        {legal.director ? <p>{legal.director}</p> : <p>Le représentant légal de l'éditeur.</p>}
      </section>
      {legal.host && (
        <section>
          <h2>Hébergement</h2>
          <p>{legal.host}</p>
        </section>
      )}
      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          La marque Monibook, le site, ses textes, son code et sa présentation sont protégés. Toute reproduction sans
          autorisation est interdite. Les contenus que vous générez avec Monibook relèvent des{" "}
          <Link to="/cgv" className="underline underline-offset-4">conditions générales de vente</Link>.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>Vous pouvez nous écrire <Contact legal={legal} />.</p>
      </section>
    </Article>
  );
}

export function TermsPage() {
  usePageMeta("Conditions générales de vente · Monibook");
  const { legal, loading } = useLegalOrSkeleton();
  return (
    <Article title="Conditions générales de vente">
      <section>
        <h2>1. Objet</h2>
        <p>
          Les présentes conditions encadrent l'accès payant à Monibook, suite en ligne de création de produits
          digitaux (recherche de niche, ebook, visuels, vidéos, textes de vente, analyse de la concurrence), et
          l'achat de crédits. Elles s'appliquent à tout paiement effectué sur le site.
        </p>
      </section>
      <section>
        <h2>2. Vendeur</h2>
        {loading ? <Skeleton className="h-24 w-full" /> : (
          <Identity legal={legal} fields={["company", "legal_form", "address", "registration", "tax_id", "email"]} />
        )}
      </section>
      <section>
        <h2>3. Compte et accès</h2>
        <p>
          L'utilisation de Monibook nécessite un compte personnel, protégé par un mot de passe que vous gardez
          confidentiel. L'accès s'obtient par un paiement unique : il n'y a pas d'abonnement ni de renouvellement
          automatique. L'accès est personnel et ne peut être ni cédé ni partagé.
        </p>
      </section>
      <section>
        <h2>4. Crédits</h2>
        <ul>
          <li>Chaque génération consomme un nombre de crédits affiché avant son lancement.</li>
          <li>
            Les crédits sont réservés au lancement, débités lorsque la génération réussit et rendus à votre solde si
            elle échoue.
          </li>
          <li>Des crédits peuvent être inclus avec l'accès ; d'autres s'achètent par packs depuis votre espace.</li>
          <li>Les crédits achetés restent sur votre solde tant que votre compte est ouvert.</li>
          <li>Les crédits ne sont ni convertibles en argent, ni transférables à un autre compte.</li>
        </ul>
      </section>
      <section>
        <h2>5. Prix et paiement</h2>
        <p>
          Les prix sont indiqués en francs CFA, sur la page <Link to="/tarifs" className="underline underline-offset-4">Tarifs</Link>{" "}
          et avant chaque paiement. Le paiement s'effectue sur la page sécurisée de notre partenaire de paiement ;
          Monibook ne conserve aucune donnée de carte ni de compte de paiement. L'accès ou les crédits sont attribués
          dès que notre partenaire nous confirme le paiement, puis un reçu vous est adressé par e-mail. Un paiement
          non confirmé n'ouvre aucun droit.
        </p>
      </section>
      <section>
        <h2>6. Exécution et réclamations</h2>
        <p>
          Le service est fourni dès la confirmation du paiement. Les crédits consommés par des générations réussies
          ne sont pas remboursables. Pour toute réclamation concernant un paiement ou une génération, contactez-nous{" "}
          <Contact legal={legal} /> : chaque demande est étudiée et reçoit une réponse.
        </p>
      </section>
      <section>
        <h2>7. Contenus générés</h2>
        <p>
          Les textes, images, vidéos et analyses sont produits automatiquement à partir des informations que vous
          fournissez. Vous les relisez avant toute publication et restez responsable de leur utilisation, notamment
          du respect des règles des plateformes publicitaires et des droits des tiers. Les analyses de marché et de
          concurrence sont des indications, pas des garanties de résultat commercial. Les résultats signalés
          « Démonstration » sont des exemples et non des productions finales.
        </p>
      </section>
      <section>
        <h2>8. Usage loyal et suspension</h2>
        <p>
          Il est interdit d'utiliser Monibook pour produire des contenus illicites, trompeurs ou portant atteinte aux
          droits d'autrui, ou de contourner ses limites techniques. En cas de fraude ou d'abus, le compte peut être
          suspendu ; la décision est motivée et vous pouvez la contester auprès du support.
        </p>
      </section>
      <section>
        <h2>9. Disponibilité</h2>
        <p>
          Nous faisons nos meilleurs efforts pour que Monibook reste disponible et que vos créations soient
          conservées. Une génération interrompue par un incident technique est reprise ou, à défaut, ses crédits vous
          sont rendus.
        </p>
      </section>
      <section>
        <h2>10. Données personnelles</h2>
        <p>
          Le traitement de vos données est décrit dans notre{" "}
          <Link to="/confidentialite" className="underline underline-offset-4">politique de confidentialité</Link>.
        </p>
      </section>
      <section>
        <h2>11. Droit applicable</h2>
        <p>
          Les présentes conditions sont régies par le droit applicable au siège du vendeur. En cas de litige, une
          solution amiable est recherchée avant toute action.
        </p>
      </section>
    </Article>
  );
}

export function PrivacyPage() {
  usePageMeta("Politique de confidentialité · Monibook");
  const { legal, loading } = useLegalOrSkeleton();
  return (
    <Article title="Politique de confidentialité">
      <section>
        <h2>Responsable du traitement</h2>
        {loading ? <Skeleton className="h-24 w-full" /> : <Identity legal={legal} fields={["company", "address", "email"]} />}
      </section>
      <section>
        <h2>Données traitées</h2>
        <ul>
          <li>Votre compte : adresse e-mail, nom affiché, mot de passe (stocké sous forme chiffrée).</li>
          <li>Vos projets et créations : les informations que vous saisissez et les contenus générés.</li>
          <li>Vos paiements : offre, montant, date et statut. Aucune donnée de carte ou de compte de paiement.</li>
          <li>Vos échanges avec le support.</li>
          <li>Des journaux techniques nécessaires à la sécurité et au bon fonctionnement du service.</li>
        </ul>
      </section>
      <section>
        <h2>Finalités</h2>
        <p>
          Ces données servent uniquement à fournir le service : créer vos contenus, tenir votre solde de crédits,
          traiter vos paiements, vous envoyer les e-mails liés à votre compte (confirmation, reçus, réponses du
          support) et assurer la sécurité. Elles ne sont ni vendues ni utilisées pour de la publicité.
        </p>
      </section>
      <section>
        <h2>Destinataires</h2>
        <p>
          Les informations nécessaires à une génération sont transmises à nos prestataires techniques, pour la seule
          durée de cette génération. Le paiement est traité par notre partenaire de paiement, les e-mails par notre
          prestataire d'envoi, et les données sont hébergées par nos hébergeurs. Tous agissent pour notre compte.
        </p>
      </section>
      <section>
        <h2>Conservation</h2>
        <p>
          Vos données sont conservées tant que votre compte est ouvert. Les traces de paiement et le journal des
          opérations sur les crédits sont conservés pendant la durée exigée par les obligations comptables.
        </p>
      </section>
      <section>
        <h2>Cookies et stockage local</h2>
        <p>
          Monibook n'utilise aucun traceur publicitaire. Le stockage de votre navigateur sert seulement à garder
          votre session ouverte et quelques préférences d'affichage.
        </p>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>
          Vous pouvez demander l'accès à vos données, leur correction ou leur suppression, ainsi que la fermeture de
          votre compte, <Contact legal={legal} />.
        </p>
      </section>
    </Article>
  );
}
