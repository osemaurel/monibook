import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TICKET_STATUS, type TicketStatus, useStaffTickets } from "@/features/support/api";
import { TicketThread } from "@/features/support/ticket-thread";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const FILTERS: TicketStatus[] = ["open", "answered", "closed"];

/** Tickets for the team: the ones waiting for an answer first, oldest on top. */
export function SupportPanel() {
  const [status, setStatus] = useState<TicketStatus>("open");
  const [selected, setSelected] = useState<string | null>(null);
  const tickets = useStaffTickets(status);

  if (selected) {
    return (
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setSelected(null)}>
          <ArrowLeft /> Toutes les demandes
        </Button>
        <TicketThread ticketId={selected} staff />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2" role="group" aria-label="Filtrer les demandes">
        {FILTERS.map((f) => (
          <Button key={f} size="sm" variant={f === status ? "default" : "outline"} aria-pressed={f === status} onClick={() => setStatus(f)}>
            {TICKET_STATUS[f].staffLabel}
          </Button>
        ))}
      </div>
      {tickets.isPending && <Skeleton className="h-32 w-full" />}
      {tickets.isError && <p className="text-sm text-destructive">Les demandes n'ont pas pu être chargées.</p>}
      {tickets.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucune demande dans cette liste.</p>}
      {tickets.data && tickets.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {tickets.data.map((ticket) => (
            <li key={ticket.id}>
              <button type="button" onClick={() => setSelected(ticket.id)}
                className="flex w-full items-start justify-between gap-3 px-3 py-3 text-left hover:bg-muted/50">
                <div className="min-w-0">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{ticket.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    Ouverte le {formatDateTime(ticket.created_at)} · dernier message {formatDateTime(ticket.last_message_at)}
                  </p>
                </div>
                <Badge variant={TICKET_STATUS[ticket.status].variant} className={cn("shrink-0")}>
                  {TICKET_STATUS[ticket.status].staffLabel}
                </Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
