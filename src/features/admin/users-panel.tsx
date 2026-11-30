import { ChevronDown, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useUserId } from "@/features/auth/auth-provider";
import { formatCredits, formatDateTime, formatInteger } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  type AdminUser,
  useAdjustCredits,
  useAdminUsers,
  USERS_PAGE,
  useSetAccess,
  useSetBlocked,
} from "./back-office-api";

const REASON_MIN = 5;

function ReasonField({ id, value, onChange, error }: { id: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>Motif (obligatoire, journalisé)</FieldLabel>
      <Textarea id={id} rows={2} maxLength={500} value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

function reasonError(reason: string) {
  return reason.trim().length < REASON_MIN ? `Au moins ${REASON_MIN} caractères.` : undefined;
}

/** Block / unblock and grant / withdraw access: one decision, always with its reason. */
function StatusAction({ user, kind }: { user: AdminUser; kind: "block" | "access" }) {
  const block = useSetBlocked();
  const access = useSetAccess();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const pending = block.isPending || access.isPending;
  const blocking = !user.blocked_at;
  const granting = !user.has_access;
  const label = kind === "block"
    ? blocking ? "Bloquer le compte" : "Débloquer le compte"
    : granting ? "Accorder l'accès" : "Retirer l'accès";

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = reasonError(reason);
    setError(found);
    if (found) return;
    const done = {
      onSuccess: () => {
        setReason("");
        toast.success(kind === "block" ? (blocking ? "Compte bloqué." : "Compte débloqué.") : granting ? "Accès accordé." : "Accès retiré.");
      },
      onError: (e: Error) => toast.error(e.message),
    };
    if (kind === "block") block.mutate({ userId: user.id, blocked: blocking, reason: reason.trim() }, done);
    else access.mutate({ userId: user.id, hasAccess: granting, reason: reason.trim() }, done);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium">{label}</p>
      {kind === "block" && blocking && (
        <p className="text-xs text-muted-foreground">Le membre est déconnecté et ne peut plus rien lancer ni payer.</p>
      )}
      <ReasonField id={`${kind}-reason-${user.id}`} value={reason} onChange={setReason} error={error} />
      <Button type="submit" variant={kind === "block" && blocking ? "destructive" : "outline"} disabled={pending}>
        {pending ? "Enregistrement…" : label}
      </Button>
    </form>
  );
}

/** Manual balance adjustment: whole credits, mandatory reason, one key per opened form. */
function AdjustCredits({ user }: { user: AdminUser }) {
  const adjust = useAdjustCredits();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({});
  const [key, setKey] = useState(() => crypto.randomUUID());
  const parsed = /^[+-−]?\d+$/.test(amount.trim()) ? Number(amount.trim().replace("−", "-")) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = {
      amount: parsed === null || parsed === 0 || Math.abs(parsed) > 1_000_000
        ? "Un entier non nul : positif pour ajouter, négatif pour retirer."
        : parsed < 0 && -parsed > user.available
        ? `Au plus ${formatCredits(user.available)} à retirer.`
        : undefined,
      reason: reasonError(reason),
    };
    setErrors(found);
    if (found.amount || found.reason) return;
    adjust.mutate({ userId: user.id, amount: parsed!, reason: reason.trim(), idempotencyKey: key }, {
      onSuccess: () => {
        toast.success(`Solde ajusté de ${parsed! > 0 ? "+" : "−"}${formatCredits(Math.abs(parsed!))}.`);
        setAmount("");
        setReason("");
        setKey(crypto.randomUUID());
      },
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Ajuster le solde</p>
      <Field data-invalid={!!errors.amount}>
        <FieldLabel htmlFor={`adjust-amount-${user.id}`}>Crédits</FieldLabel>
        <Input id={`adjust-amount-${user.id}`} inputMode="numeric" placeholder="Ex. 50 ou -20" value={amount}
          aria-invalid={!!errors.amount} onChange={(e) => setAmount(e.target.value)} />
        {errors.amount ? <FieldError>{errors.amount}</FieldError> : (
          <FieldDescription>Solde actuel : {formatCredits(user.available)}. Le solde ne peut pas devenir négatif.</FieldDescription>
        )}
      </Field>
      <ReasonField id={`adjust-reason-${user.id}`} value={reason} onChange={setReason} error={errors.reason} />
      <Button type="submit" variant="outline" disabled={adjust.isPending}>
        {adjust.isPending
          ? "Enregistrement…"
          : parsed && parsed > 0 ? `Ajouter ${formatCredits(parsed)}`
          : parsed && parsed < 0 ? `Retirer ${formatCredits(-parsed)}`
          : "Ajuster le solde"}
      </Button>
    </form>
  );
}

function UserRow({ user, me }: { user: AdminUser; me: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col">
      <button type="button" className="flex items-start justify-between gap-3 px-3 py-3 text-left hover:bg-muted/50"
        aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <div className="min-w-0">
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{user.email}</p>
          <p className="text-xs text-muted-foreground">
            {user.display_name ? `${user.display_name} · ` : ""}inscrit le {formatDateTime(user.created_at)}
            {user.last_sign_in_at && ` · vu le ${formatDateTime(user.last_sign_in_at)}`}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {user.blocked_at
              ? <Badge variant="destructive">Bloqué</Badge>
              : <Badge variant={user.has_access ? "default" : "outline"}>{user.has_access ? "Accès actif" : "Sans accès"}</Badge>}
            {user.is_admin && <Badge variant="secondary">Admin</Badge>}
            <Badge variant="outline">{formatCredits(user.available)}</Badge>
          </div>
        </div>
        <ChevronDown className={cn("mt-1 size-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-4">
          {user.blocked_at && (
            <p className="text-xs text-muted-foreground">
              Bloqué le {formatDateTime(user.blocked_at)} : {user.blocked_reason}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <AdjustCredits user={user} />
            <StatusAction user={user} kind="access" />
            {!user.is_admin && !me && <StatusAction user={user} kind="block" />}
          </div>
        </div>
      )}
    </li>
  );
}

export function UsersPanel() {
  const me = useUserId();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const users = useAdminUsers(search, page);
  const total = users.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE));

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(draft.trim());
          setPage(0);
        }}
      >
        <Input aria-label="Rechercher un membre" placeholder="E-mail ou nom" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" variant="outline" size="icon" aria-label="Rechercher"><Search /></Button>
      </form>

      {users.isPending && <Skeleton className="h-48 w-full" />}
      {users.isError && <p className="text-sm text-destructive">{users.error.message}</p>}
      {users.data && (
        <>
          <p className="text-sm text-muted-foreground">
            {formatInteger(total)} membre{total > 1 ? "s" : ""}{search && ` pour « ${search} »`}
          </p>
          {users.data.users.length > 0 && (
            <ul className={cn("divide-y rounded-lg border", users.isPlaceholderData && "opacity-60")}>
              {users.data.users.map((user) => <UserRow key={user.id} user={user} me={user.id === me} />)}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between gap-2">
              <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Précédents</Button>
              <span className="text-sm text-muted-foreground">Page {page + 1} sur {pages}</span>
              <Button variant="outline" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Suivants</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
