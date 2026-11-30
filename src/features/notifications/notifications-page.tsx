import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Notification, useMarkAllRead, useNotifications } from "./api";

function Item({ notification }: { notification: Notification }) {
  const unread = notification.read_at === null;
  const content = (
    <div className="flex items-start gap-3 px-4 py-3">
      <span
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", unread ? "bg-primary" : "bg-transparent")}
        aria-label={unread ? "Non lue" : undefined}
      />
      <div className="min-w-0">
        <p className={cn("text-sm", unread && "font-medium")}>{notification.title}</p>
        {notification.body && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{notification.body}</p>}
        <p className="text-xs text-muted-foreground">{formatDateTime(notification.created_at)}</p>
      </div>
    </div>
  );
  return (
    <li>
      {notification.link ? <Link to={notification.link} className="block hover:bg-muted/50">{content}</Link> : content}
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

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Notifications</h1>
      {notifications.isPending && <Skeleton className="h-40 w-full" />}
      {notifications.isError && <p className="text-sm text-destructive">Les notifications n'ont pas pu être chargées.</p>}
      {notifications.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune notification. Vous serez prévenu ici de la fin de vos longues générations, de vos paiements et des
          réponses du support.
        </p>
      )}
      {notifications.data && notifications.data.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {notifications.data.map((n) => <Item key={n.id} notification={n} />)}
        </ul>
      )}
    </div>
  );
}
