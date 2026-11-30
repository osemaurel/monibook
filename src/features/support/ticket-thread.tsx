import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TICKET_STATUS, useCloseTicket, useReplyTicket, useTicket } from "./api";

/** A ticket's conversation, seen by its author or (staff) by the team. */
export function TicketThread({ ticketId, staff = false }: { ticketId: string; staff?: boolean }) {
  const thread = useTicket(ticketId);
  const reply = useReplyTicket(ticketId, staff);
  const close = useCloseTicket(ticketId);
  const [body, setBody] = useState("");

  if (thread.isPending) return <Skeleton className="h-48 w-full" />;
  if (thread.isError) return <p className="text-sm text-destructive">Cette demande n'a pas pu être chargée.</p>;
  if (!thread.data) return <p className="text-sm text-muted-foreground">Cette demande est introuvable.</p>;

  const { ticket, messages } = thread.data;
  const status = TICKET_STATUS[ticket.status];

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    reply.mutate(text, {
      onSuccess: () => {
        setBody("");
        toast.success(staff ? "Réponse envoyée. Le client est prévenu." : "Message envoyé.");
      },
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-medium [overflow-wrap:anywhere]">{ticket.subject}</h2>
        <Badge variant={status.variant}>{staff ? status.staffLabel : status.label}</Badge>
      </div>

      <ol className="flex flex-col gap-3">
        {messages.map((message) => {
          const mine = message.from_staff === staff;
          return (
            <li
              key={message.id}
              className={cn(
                "flex max-w-[85%] flex-col gap-1 rounded-lg border px-3 py-2",
                mine ? "self-end bg-muted" : "self-start",
              )}
            >
              <p className="text-xs font-medium text-muted-foreground">
                {message.from_staff ? "Support Monibook" : staff ? "Client" : "Vous"} · {formatDateTime(message.created_at)}
              </p>
              <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
            </li>
          );
        })}
      </ol>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field>
          <FieldLabel htmlFor={`reply-${ticketId}`}>
            {staff ? "Votre réponse" : ticket.status === "closed" ? "Rouvrir avec un nouveau message" : "Votre message"}
          </FieldLabel>
          <Textarea
            id={`reply-${ticketId}`}
            value={body}
            maxLength={5000}
            rows={4}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" disabled={reply.isPending || body.trim().length === 0}>
            {reply.isPending ? "Envoi…" : staff ? "Envoyer la réponse" : "Envoyer"}
          </Button>
          {ticket.status !== "closed" && (
            <Button
              type="button"
              variant="outline"
              disabled={close.isPending}
              onClick={() =>
                close.mutate(undefined, {
                  onSuccess: () => toast.success("Demande fermée."),
                  onError: (error) => toast.error(error.message),
                })}
            >
              {staff ? "Fermer la demande" : "Mon problème est résolu"}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
