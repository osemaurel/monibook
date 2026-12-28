import { ArrowLeft, MessageSquare, MessageSquarePlus, MessagesSquare, Send } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { PageIntro, Panel } from "@/components/creation-kit";
import { EmptyState } from "@/components/illustration";
import { ILLUSTRATIONS } from "@/components/illustrations";
import { Badge } from "@/components/ui/badge";
import { LEGAL_LINKS } from "@/features/public/public-layout";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { TICKET_STATUS, useMyTickets, useOpenTicket } from "./api";
import { TicketThread } from "./ticket-thread";

function NewTicketForm() {
  const open = useOpenTicket();
  const navigate = useNavigate();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<{ subject?: string; body?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = {
      subject: subject.trim().length < 3 ? "Indiquez un sujet d'au moins 3 caractères." : undefined,
      body: body.trim().length < 10 ? "Décrivez votre demande en quelques mots (10 caractères au moins)." : undefined,
    };
    setErrors(found);
    if (found.subject || found.body) return;
    open.mutate({ subject: subject.trim(), body: body.trim() }, {
      onSuccess: (id) => {
        toast.success("Demande envoyée. Nous vous répondons ici et par e-mail.");
        navigate(`/support/${id}`);
      },
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <Panel icon={MessageSquarePlus} title="Nouvelle demande">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FieldGroup>
          <Field data-invalid={!!errors.subject}>
            <FieldLabel htmlFor="ticket-subject">Sujet</FieldLabel>
            <Input
              id="ticket-subject"
              value={subject}
              maxLength={120}
              aria-invalid={!!errors.subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            {errors.subject && <FieldError>{errors.subject}</FieldError>}
          </Field>
          <Field data-invalid={!!errors.body}>
            <FieldLabel htmlFor="ticket-body">Message</FieldLabel>
            <Textarea
              id="ticket-body"
              value={body}
              rows={5}
              maxLength={5000}
              aria-invalid={!!errors.body}
              onChange={(e) => setBody(e.target.value)}
            />
            {errors.body ? <FieldError>{errors.body}</FieldError> : (
              <FieldDescription>Pour un paiement, indiquez la date, l'heure et le montant.</FieldDescription>
            )}
          </Field>
        </FieldGroup>
        <div className="flex justify-end">
          <Button type="submit" disabled={open.isPending} className="w-full sm:w-auto">
            <Send data-icon="inline-start" /> {open.isPending ? "Envoi…" : "Envoyer ma demande"}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export function SupportPage() {
  const tickets = useMyTickets();
  return (
    <div className="flex flex-col gap-4">
      <PageIntro
        title="Aide et support"
        description="Un paiement, une génération, une question : écrivez-nous, l'équipe vous répond ici et vous êtes prévenu par e-mail."
      />
      <NewTicketForm />
      <section className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-body text-muted-foreground">
          <MessagesSquare className="size-4" aria-hidden /> Vos demandes
        </h2>
        {tickets.isPending && <Skeleton className="h-24 w-full" />}
        {tickets.isError && <p className="text-sm text-destructive">Vos demandes n'ont pas pu être chargées.</p>}
        {tickets.data?.length === 0 && <EmptyState image={ILLUSTRATIONS.support}>Aucune demande pour le moment.</EmptyState>}
        {tickets.data && tickets.data.length > 0 && (
          <ul className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
            {tickets.data.map((ticket) => {
              const status = TICKET_STATUS[ticket.status];
              return (
                <li key={ticket.id}>
                  <Link to={`/support/${ticket.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-muted/50">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full border bg-muted">
                      <MessageSquare className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-semibold [overflow-wrap:anywhere]">{ticket.subject}</p>
                      <p className="text-caption text-muted-foreground">Dernier message : {formatDateTime(ticket.last_message_at)}</p>
                    </div>
                    <Badge variant={status.variant} className="shrink-0">{status.label}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2 border-t pt-4">
        <h2 className="section-label">Informations</h2>
        <nav aria-label="Informations" className="flex flex-wrap gap-x-4 gap-y-1 text-body">
          {LEGAL_LINKS.map(({ to, label }) => (
            <Link key={to} to={to} className="text-muted-foreground hover:text-foreground">{label}</Link>
          ))}
        </nav>
      </section>
    </div>
  );
}

export function TicketPage() {
  const { ticketId } = useParams();
  return (
    <div className="flex flex-col gap-4">
      <Link to="/support" className="flex items-center gap-1 text-body text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Toutes vos demandes
      </Link>
      <TicketThread ticketId={ticketId!} />
    </div>
  );
}
