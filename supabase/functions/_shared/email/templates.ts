import { z } from "../deps.ts";
import { formatFcfa } from "../format.ts";

// The e-mails Monibook sends, in French, plain and light (read on phones, sometimes on slow networks).

export const SITE_URL = (Deno.env.get("PUBLIC_SITE_URL") ?? "https://monibook.vercel.app").replace(/\/$/, "");

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Rendered {
  subject: string;
  html: string;
  text: string;
}

function layout(title: string, paragraphs: string[], link?: { label: string; path: string }): Rendered {
  const url = link ? `${SITE_URL}${link.path}` : null;
  const html = [
    `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f6f6f6;font-family:Arial,sans-serif;color:#111">`,
    `<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:24px">`,
    `<p style="margin:0 0 16px;font-weight:bold;font-size:18px">Monibook</p>`,
    `<h1 style="font-size:20px;margin:0 0 16px">${escape(title)}</h1>`,
    ...paragraphs.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 12px">${escape(p)}</p>`),
    url
      ? `<p style="margin:20px 0"><a href="${
        escape(url)
      }" style="background:#111;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;display:inline-block">${
        escape(link!.label)
      }</a></p>`
      : "",
    `<p style="font-size:12px;color:#666;margin:24px 0 0">Vous recevez cet e-mail parce que vous avez un compte Monibook.</p>`,
    `</div></body></html>`,
  ].join("");
  const text = [title, "", ...paragraphs, ...(url ? ["", `${link!.label} : ${url}`] : [])].join("\n");
  return { subject: title, html, text };
}

const Receipt = z.object({
  label: z.string(),
  amount_fcfa: z.number().int(),
  currency: z.string(),
  credits: z.number().int(),
  payment_id: z.string(),
  paid_at: z.string().nullable().optional(),
});
const Ticket = z.object({ subject: z.string(), ticket_id: z.string() });
const Alert = z.object({ title: z.string(), body: z.string() });

export const TEMPLATES = [
  "access_granted",
  "payment_confirmed",
  "ticket_answered",
  "monitoring_alert",
] as const;

/** Null when the template is unknown or its data incomplete: the e-mail is then given up, not sent wrong. */
export function renderEmail(template: string, data: unknown): Rendered | null {
  switch (template) {
    case "access_granted":
      return layout("Votre accès à Monibook est actif", [
        "Bienvenue ! Vous pouvez maintenant créer vos projets : ebook, visuels, vidéos et textes de vente.",
      ], { label: "Ouvrir Monibook", path: "/" });
    case "payment_confirmed": {
      const r = Receipt.safeParse(data);
      if (!r.success) return null;
      const date = r.data.paid_at ? new Date(r.data.paid_at).toLocaleDateString("fr-FR") : null;
      return layout("Paiement confirmé", [
        `Nous avons bien reçu votre paiement de ${formatFcfa(r.data.amount_fcfa)} pour : ${r.data.label}.`,
        ...(r.data.credits > 0 ? [`${r.data.credits} crédits ont été ajoutés à votre solde.`] : []),
        `Référence : ${r.data.payment_id}${date ? `, le ${date}` : ""}.`,
        "Conservez cet e-mail : il vaut reçu.",
      ], { label: "Voir mes crédits", path: "/credits" });
    }
    case "ticket_answered": {
      const t = Ticket.safeParse(data);
      if (!t.success) return null;
      return layout(
        "Le support vous a répondu",
        [`Votre demande « ${t.data.subject} » a reçu une réponse.`],
        {
          label: "Lire la réponse",
          path: `/support/${t.data.ticket_id}`,
        },
      );
    }
    case "monitoring_alert": {
      const a = Alert.safeParse(data);
      if (!a.success) return null;
      return layout(`Supervision : ${a.data.title}`, [a.data.body], {
        label: "Ouvrir la supervision",
        path: "/admin?onglet=supervision",
      });
    }
    default:
      return null;
  }
}
