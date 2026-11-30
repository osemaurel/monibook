import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LEGAL_FIELDS,
  type Legal,
  MODULE_KEYS,
  MODULE_LABELS,
  type ModuleSwitches,
  useLegal,
  useModules,
} from "@/features/settings/public-settings";
import { type ProviderSettings, useProviderSettings, useUpdateSetting } from "./back-office-api";

// 1. Modules ------------------------------------------------------------------------------------

function ModulesForm({ modules }: { modules: ModuleSwitches }) {
  const update = useUpdateSetting();
  const [values, setValues] = useState(modules);
  const changed = MODULE_KEYS.some((key) => values[key] !== modules[key]);

  function submit(event: FormEvent) {
    event.preventDefault();
    update.mutate({ key: "modules", value: values }, {
      onSuccess: () => toast.success("Services enregistrés."),
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ul className="divide-y rounded-lg border">
        {MODULE_KEYS.map((key) => (
          <li key={key}>
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span>{MODULE_LABELS[key]}</span>
              <input
                type="checkbox"
                className="size-4"
                checked={values[key]}
                onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.checked }))}
              />
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Un service désactivé disparaît des écrans et le serveur refuse ses nouvelles générations. Les générations en
        cours se terminent normalement.
      </p>
      <Button type="submit" variant="outline" disabled={!changed || update.isPending}>
        {update.isPending ? "Enregistrement…" : "Enregistrer les services"}
      </Button>
    </form>
  );
}

// 2. Providers ------------------------------------------------------------------------------------

const SERVICES: { key: string; label: string; setting: "providers" | "channels" }[] = [
  { key: "text", label: "Rédaction", setting: "providers" },
  { key: "image", label: "Images", setting: "providers" },
  { key: "video", label: "Vidéo avec présentateur", setting: "providers" },
  { key: "voice", label: "Voix", setting: "providers" },
  { key: "ads", label: "Veille publicitaire et tendances", setting: "providers" },
  { key: "payment", label: "Paiement en ligne", setting: "channels" },
  { key: "email", label: "E-mails transactionnels", setting: "channels" },
];

const SIMULATION = "simulation";

/** Providers are never named on screen: a simulation, or the connected service(s) in catalogue order. */
function optionLabel(options: string[], option: string): string {
  if (option === SIMULATION) return "Simulation (démonstration)";
  const real = options.filter((o) => o !== SIMULATION);
  return real.length > 1 ? `Service connecté n° ${real.indexOf(option) + 1}` : "Service connecté";
}

function ProvidersForm({ settings }: { settings: ProviderSettings }) {
  const update = useUpdateSetting();
  const [values, setValues] = useState<Record<string, string>>(settings.active);

  function save(setting: "providers" | "channels") {
    const value = Object.fromEntries(
      SERVICES.filter((s) => s.setting === setting && values[s.key]).map((s) => [s.key, values[s.key]]),
    );
    update.mutate({ key: setting, value }, {
      onSuccess: () => toast.success("Prestataires enregistrés."),
      onError: (error) => toast.error(error.message),
    });
  }

  const changed = (setting: "providers" | "channels") =>
    SERVICES.some((s) => s.setting === setting && values[s.key] !== settings.active[s.key]);

  return (
    <div className="flex flex-col gap-4">
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        {SERVICES.map((service) => {
          const options = settings.catalog[service.key] ?? [];
          return (
            <Field key={service.key}>
              <FieldLabel htmlFor={`provider-${service.key}`}>{service.label}</FieldLabel>
              {options.length > 1
                ? (
                  <Select value={values[service.key] ?? ""} onValueChange={(v) => setValues((all) => ({ ...all, [service.key]: v }))}>
                    <SelectTrigger id={`provider-${service.key}`} className="w-full"><SelectValue placeholder="Aucun" /></SelectTrigger>
                    <SelectContent>
                      {options.map((o) => <SelectItem key={o} value={o}>{optionLabel(options, o)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )
                : (
                  <p id={`provider-${service.key}`} className="text-sm">
                    {options[0] ? optionLabel(options, options[0]) : "Aucun"}
                    {options[0] && values[service.key] !== options[0] && (
                      <Button type="button" variant="link" className="h-auto px-2 py-0"
                        onClick={() => setValues((all) => ({ ...all, [service.key]: options[0] }))}>
                        Activer
                      </Button>
                    )}
                  </p>
                )}
              {options.length <= 1 && <FieldDescription>Seul choix disponible.</FieldDescription>}
            </Field>
          );
        })}
      </FieldGroup>
      <p className="text-xs text-muted-foreground">
        Les clés des services connectés sont des secrets du serveur, jamais saisies ici. Un service connecté sans clé
        reste inactif : le paiement en ligne n'apparaît alors pas aux membres.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" disabled={!changed("providers") || update.isPending} onClick={() => save("providers")}>
          Enregistrer les services de génération
        </Button>
        <Button type="button" variant="outline" disabled={!changed("channels") || update.isPending} onClick={() => save("channels")}>
          Enregistrer paiement et e-mails
        </Button>
      </div>
    </div>
  );
}

// 3. Legal identity -------------------------------------------------------------------------------

function LegalForm({ legal }: { legal: Legal }) {
  const update = useUpdateSetting();
  const [values, setValues] = useState<Legal>(legal);
  const missing = LEGAL_FIELDS.filter(({ key }) => !values[key]?.trim()).length;

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = Object.fromEntries(
      LEGAL_FIELDS.flatMap(({ key }) => (values[key]?.trim() ? [[key, values[key]!.trim().slice(0, 300)]] : [])),
    );
    update.mutate({ key: "legal", value }, {
      onSuccess: () => toast.success("Identité légale enregistrée. Les pages légales sont à jour."),
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        {LEGAL_FIELDS.map(({ key, label }) => (
          <Field key={key}>
            <FieldLabel htmlFor={`legal-${key}`}>{label}</FieldLabel>
            <Input id={`legal-${key}`} value={values[key] ?? ""} maxLength={300}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} />
          </Field>
        ))}
      </FieldGroup>
      <p className="text-xs text-muted-foreground">
        Repris dans les mentions légales, les CGV et la politique de confidentialité.
        {missing > 0 && ` ${missing} champ${missing > 1 ? "s" : ""} à compléter avant la première vente.`}
      </p>
      <Button type="submit" variant="outline" disabled={update.isPending}>
        {update.isPending ? "Enregistrement…" : "Enregistrer l'identité légale"}
      </Button>
    </form>
  );
}

export function ServicesPanel() {
  const modules = useModules();
  const providers = useProviderSettings();
  const legal = useLegal();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Services proposés</CardTitle>
          <CardDescription>Activez ou suspendez chaque service pour tous les membres.</CardDescription>
        </CardHeader>
        <CardContent>
          {modules.data ? <ModulesForm modules={modules.data} key={JSON.stringify(modules.data)} /> : <Skeleton className="h-40 w-full" />}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Prestataires actifs</CardTitle>
          <CardDescription>Le service utilisé par chaque type de génération, le paiement et les e-mails.</CardDescription>
        </CardHeader>
        <CardContent>
          {providers.isError && <p className="text-sm text-destructive">{providers.error.message}</p>}
          {providers.data
            ? <ProvidersForm settings={providers.data} key={JSON.stringify(providers.data.active)} />
            : !providers.isError && <Skeleton className="h-40 w-full" />}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Identité légale</CardTitle>
          <CardDescription>L'éditeur du site, tel qu'il apparaît dans les pages légales.</CardDescription>
        </CardHeader>
        <CardContent>
          {legal.data ? <LegalForm legal={legal.data} key={JSON.stringify(legal.data)} /> : <Skeleton className="h-40 w-full" />}
        </CardContent>
      </Card>
    </div>
  );
}
