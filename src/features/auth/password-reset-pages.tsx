import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import { AuthLayout } from "./auth-layout";
import { useAuth } from "./auth-provider";
import { PasswordInput } from "./password-input";
import { PASSWORD_MIN_LENGTH } from "./signup-schema";

const BACK_TO_LOGIN = (
  <Link to="/connexion" className="font-medium text-foreground underline underline-offset-4">Retour à la connexion</Link>
);

/** Asks for a reset link. The answer is the same whether the address exists or not. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "sent" | "error">("idle");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("pending");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/nouveau-mot-de-passe`,
    });
    // A rate limit is the only refusal worth telling apart; an unknown address is not revealed.
    setState(error && error.status === 429 ? "error" : "sent");
  }

  return (
    <AuthLayout title="Mot de passe oublié" description="Recevez un lien pour choisir un nouveau mot de passe." footer={BACK_TO_LOGIN}>
      {state === "sent"
        ? (
          <p className="text-sm" role="status">
            Si un compte existe pour <strong className="[overflow-wrap:anywhere]">{email.trim().toLowerCase()}</strong>, un
            e-mail vient de lui être envoyé. Ouvrez le lien qu'il contient (valable une heure) ; pensez à regarder dans les
            courriers indésirables.
          </p>
        )
        : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="email">Adresse e-mail</FieldLabel>
              <Input id="email" type="email" inputMode="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {state === "error" && (
              <p className="text-sm text-destructive" role="alert">
                Trop de demandes en peu de temps. Patientez quelques minutes, puis réessayez.
              </p>
            )}
            <Button type="submit" size="lg" disabled={state === "pending"}>
              {state === "pending" ? "Envoi…" : "Recevoir le lien"}
            </Button>
          </form>
        )}
    </AuthLayout>
  );
}

/** Reached from the e-mail link: the link opened a session, the member now chooses a new password. */
export function NewPasswordPage() {
  const { session, loading, linkError } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (loading) return <AuthLayout title="Nouveau mot de passe" description="Vérification du lien…"><span /></AuthLayout>;

  if (!session || linkError) {
    return (
      <AuthLayout title="Lien expiré" description="Ce lien n'est plus valable : il a expiré ou a déjà servi." footer={BACK_TO_LOGIN}>
        <Button asChild size="lg"><Link to="/mot-de-passe-oublie">Recevoir un nouveau lien</Link></Button>
      </AuthLayout>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Choisissez un mot de passe d'au moins ${PASSWORD_MIN_LENGTH} caractères.`);
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (!error) return navigate("/", { replace: true });
    setError(
      error.code === "same_password"
        ? "Ce mot de passe est celui que vous utilisez déjà. Choisissez-en un autre."
        : error.code === "weak_password"
        ? "Ce mot de passe est trop faible ou trop courant. Choisissez-en un autre."
        : "Le mot de passe n'a pas pu être changé. Réessayez.",
    );
  }

  return (
    <AuthLayout title="Nouveau mot de passe" description={`Pour le compte ${session.user.email ?? ""}.`}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="new-password">Nouveau mot de passe</FieldLabel>
            <PasswordInput id="new-password" autoComplete="new-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} />
            <FieldDescription>Au moins {PASSWORD_MIN_LENGTH} caractères.</FieldDescription>
          </Field>
        </FieldGroup>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer et continuer"}</Button>
      </form>
    </AuthLayout>
  );
}
