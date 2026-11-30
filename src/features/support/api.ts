import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Enums } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

// Tickets are written only through the database functions, which take the author from the session:
// no user id is ever sent from here.

export type TicketStatus = Enums<"ticket_status">;

export interface Ticket {
  id: string;
  user_id: string;
  subject: string;
  status: TicketStatus;
  created_at: string;
  last_message_at: string;
}

export interface TicketMessage {
  id: number;
  from_staff: boolean;
  body: string;
  created_at: string;
}

export const TICKET_STATUS: Record<TicketStatus, { label: string; staffLabel: string; variant: "default" | "secondary" | "outline" }> = {
  open: { label: "En attente de réponse", staffLabel: "À traiter", variant: "default" },
  answered: { label: "Répondu", staffLabel: "Répondu", variant: "secondary" },
  closed: { label: "Fermé", staffLabel: "Fermé", variant: "outline" },
};

export const supportKeys = {
  all: ["support"] as const,
  mine: ["support", "mine"] as const,
  staff: (status: TicketStatus) => ["support", "staff", status] as const,
  ticket: (id: string) => ["support", "ticket", id] as const,
};

const SUPPORT_ERRORS: Record<string, string> = {
  too_many_tickets: "Vous avez déjà 5 demandes ouvertes. Fermez-en une ou complétez une demande existante.",
  too_many_messages: "Vous avez envoyé beaucoup de messages aujourd'hui. Réessayez demain.",
  ticket_not_found: "Cette demande est introuvable.",
  not_authenticated: "Votre session a expiré. Veuillez vous reconnecter.",
  admin_only: "Action réservée à l'équipe.",
};

export function supportError(error: { message?: string } | null): Error {
  const code = error?.message?.match(/^[a-z_]+$/)?.[0];
  return new Error((code && SUPPORT_ERRORS[code]) ?? "Une erreur est survenue. Veuillez réessayer.");
}

const TICKET_COLUMNS = "id, user_id, subject, status, created_at, last_message_at";

/** The caller's own tickets (the database shows nothing else to a member). */
export function useMyTickets() {
  return useQuery({
    queryKey: supportKeys.mine,
    queryFn: async (): Promise<Ticket[]> => {
      const { data, error } = await supabase
        .from("support_tickets")
        .select(TICKET_COLUMNS)
        .order("last_message_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
}

/** For admins: every ticket in a status, oldest waiting first when they need an answer. */
export function useStaffTickets(status: TicketStatus) {
  return useQuery({
    queryKey: supportKeys.staff(status),
    refetchInterval: 60_000,
    queryFn: async (): Promise<Ticket[]> => {
      const { data, error } = await supabase
        .from("support_tickets")
        .select(TICKET_COLUMNS)
        .eq("status", status)
        .order("last_message_at", { ascending: status === "open" })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
}

/** A ticket and its messages, followed while it is open. */
export function useTicket(id: string) {
  return useQuery({
    queryKey: supportKeys.ticket(id),
    queryFn: async () => {
      const [ticket, messages] = await Promise.all([
        supabase.from("support_tickets").select(TICKET_COLUMNS).eq("id", id).maybeSingle(),
        supabase.from("support_messages").select("id, from_staff, body, created_at").eq("ticket_id", id).order("id"),
      ]);
      if (ticket.error) throw ticket.error;
      if (messages.error) throw messages.error;
      return ticket.data ? { ticket: ticket.data as Ticket, messages: messages.data as TicketMessage[] } : null;
    },
    refetchInterval: (query) => (query.state.data?.ticket.status === "closed" ? false : 30_000),
  });
}

export function useOpenTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { subject: string; body: string }) => {
      const { data, error } = await supabase.rpc("open_ticket", { p_subject: args.subject, p_body: args.body });
      if (error) throw supportError(error);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}

/** A member's reply (reopens the ticket) or, with staff, the team's answer (notifies the member). */
export function useReplyTicket(ticketId: string, staff: boolean) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = staff
        ? await supabase.rpc("admin_reply_ticket", { p_ticket_id: ticketId, p_body: body })
        : await supabase.rpc("reply_ticket", { p_ticket_id: ticketId, p_body: body });
      if (error) throw supportError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}

export function useCloseTicket(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("close_ticket", { p_ticket_id: ticketId });
      if (error) throw supportError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}
