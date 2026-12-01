import { ArrowLeft } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <Card>
      <CardHeader>
        <CardTitle>Nouvelle demande</CardTitle>
        <CardDescription>
          Un paiement, une génération, une question ? Décrivez votre situation : l'équipe vous répond ici, et vous
          êtes prévenu par e-mail.
        </CardDescription>
      </CardHeader>
      <CardContent>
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
          <Button type="submit" disabled={open.isPending}>{open.isPending ? "Envoi…" : "Envoyer ma demande"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function SupportPage() {
  const tickets = useMyTickets();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-stat font-semibold">Aide et support</h1>
      <NewTicketForm />
      <section className="flex flex-col gap-3">
        <h2 className="text-lead font-medium">Vos demandes</h2>
        {tickets.isPending && <Skeleton className="h-24 w-full" />}
        {tickets.isError && <p className="text-sm text-destructive">Vos demandes n'ont pas pu être chargées.</p>}
        {tickets.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucune demande pour le moment.</p>}
        {tickets.data && tickets.data.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {tickets.data.map((ticket) => {
              const status = TICKET_STATUS[ticket.status];
              return (
                <li key={ticket.id}>
                  <Link to={`/support/${ticket.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                    <div className="min-w-0">
                      <p className="text-sm font-medium [overflow-wrap:anywhere]">{ticket.subject}</p>
                      <p className="text-xs text-muted-foreground">Dernier message : {formatDateTime(ticket.last_message_at)}</p>
                    </div>
                    <Badge variant={status.variant} className="shrink-0">{status.label}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export function TicketPage() {
  const { ticketId } = useParams();
  return (
    <div className="flex flex-col gap-4">
      <Link to="/support" className="flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Toutes vos demandes
      </Link>
      <TicketThread ticketId={ticketId!} />
    </div>
  );
}
