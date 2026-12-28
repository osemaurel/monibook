import {
  Bell,
  CircleAlert,
  CircleCheck,
  Coins,
  KeyRound,
  type LucideIcon,
  MessageSquare,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Notification, useMarkAllRead, useNotifications } from "./api";

const KIND_ICONS: Record<string, LucideIcon> = {
  job_done: CircleCheck,
  job_failed: TriangleAlert,
  payment: Wallet,
  credits: Coins,
  access: KeyRound,
  support: MessageSquare,
  monitoring: CircleAlert,
};

const dayFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** One event of the activity feed: its node on the line, its title, then its card. */
function Item({ notification }: { notification: Notification }) {
  const unread = notification.read_at === null;
  const Icon = KIND_ICONS[notification.kind] ?? Bell;
  return (
    <li className="relative flex gap-3 pb-6">
      <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-muted text-foreground">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1.5">
        <p className="flex items-center gap-2 text-body">
          {unread && <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-label="Non lue" />}
          <span className={cn(unread && "font-semibold")}>{notification.title}</span>
        </p>
        <div className="flex items-start gap-3 rounded-card border bg-card shadow-card p-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {notification.body && <p className="text-body [overflow-wrap:anywhere]">{notification.body}</p>}
            <p className="text-caption text-muted-foreground">{formatDateTime(notification.created_at)}</p>
          </div>
          {notification.link && (
            <Button variant="secondary" size="sm" asChild>
              <Link to={notification.link}>Ouvrir</Link>
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

export function NotificationsPage() {
  const notifications = useNotifications();
  const markAllRead = useMarkAllRead();
  const marked = useRef(false);
  const hasUnread = notifications.data?.some((n) => n.read_at === null) ?? false;

  // Opening the page reads them: the bell goes back to zero, the dots stay for this visit.
  useEffect(() => {
    if (!hasUnread || marked.current) return;
    marked.current = true;
    markAllRead.mutate();
  }, [hasUnread, markAllRead]);

  const days = new Map<string, Notification[]>();
  for (const n of notifications.data ?? []) {
    const day = dayFormat.format(new Date(n.created_at));
    days.set(day, [...(days.get(day) ?? []), n]);
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-stat font-semibold">Notifications</h1>
      {notifications.isPending && <Skeleton className="h-40 w-full rounded-card" />}
      {notifications.isError && <p className="text-body text-destructive">Les notifications n'ont pas pu être chargées.</p>}
      {notifications.data?.length === 0 && (
        <div className="flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-card bg-muted p-4 text-center">
          <Bell className="size-5 text-muted-foreground" aria-hidden />
          <p className="max-w-md text-caption text-muted-foreground">
            Aucune notification. Vous serez prévenu ici de la fin de vos longues générations, de vos paiements et des
            réponses du support.
          </p>
        </div>
      )}
      {[...days.entries()].map(([day, items]) => (
        <section key={day} className="flex flex-col gap-3">
          <div className="flex items-center gap-3 text-caption font-medium tracking-wide text-muted-foreground uppercase">
            <span className="h-px flex-1 bg-border" />
            {day}
            <span className="h-px flex-1 bg-border" />
          </div>
          <ol className="relative before:absolute before:top-4 before:bottom-6 before:left-4 before:w-px before:bg-border">
            {items.map((n) => <Item key={n.id} notification={n} />)}
          </ol>
        </section>
      ))}
    </div>
  );
}
