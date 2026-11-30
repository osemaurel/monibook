import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { type CreditCosts, useCreditCosts } from "@/features/credits/use-credits";
import { BILLABLE_JOB_KINDS, jobKindLabel } from "@/features/jobs/job-kinds";
import { type Offers, type Pack, useOffers } from "@/features/settings/public-settings";
import type { Json } from "@/lib/database.types";
import { formatCredits, formatFcfa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useUpdateSetting } from "./back-office-api";
import { cheapestSource, minimumCredits, simulateMargins } from "./pricing";

function wholeNumber(raw: string, min: number, max: number): number | null {
  const text = raw.replace(/\s/g, "");
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

function slug(label: string, taken: Set<string>): string {
  const base = label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24) || "pack";
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

interface PackDraft {
  id: string | null;
  label: string;
  credits: string;
  price: string;
}

const PRICE_MAX = 10_000_000;

// 1. Access price and credit packs -----------------------------------------------------------------

function OffersForm({ offers }: { offers: Offers | null }) {
  const update = useUpdateSetting();
  const [currency, setCurrency] = useState<Offers["currency"]>(offers?.currency ?? "XOF");
  const [accessPrice, setAccessPrice] = useState(offers ? String(offers.access.price_fcfa) : "");
  const [accessCredits, setAccessCredits] = useState(offers ? String(offers.access.credits) : "0");
  const [packs, setPacks] = useState<PackDraft[]>(
    offers?.packs.map((p) => ({ id: p.id, label: p.label, credits: String(p.credits), price: String(p.price_fcfa) })) ?? [],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  function setPack(index: number, patch: Partial<PackDraft>) {
    setPacks((all) => all.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const price = wholeNumber(accessPrice, 100, PRICE_MAX);
    if (price === null) found.accessPrice = `Entre 100 et ${formatFcfa(PRICE_MAX)}.`;
    const credits = wholeNumber(accessCredits, 0, 100_000);
    if (credits === null) found.accessCredits = "Entre 0 et 100 000.";
    const taken = new Set(packs.flatMap((p) => (p.id ? [p.id] : [])));
    const saved: Pack[] = [];
    packs.forEach((p, i) => {
      const label = p.label.trim();
      const packCredits = wholeNumber(p.credits, 1, 100_000);
      const packPrice = wholeNumber(p.price, 100, PRICE_MAX);
      if (label.length < 1 || label.length > 40) found[`label-${i}`] = "De 1 à 40 caractères.";
      if (packCredits === null) found[`credits-${i}`] = "Entre 1 et 100 000.";
      if (packPrice === null) found[`price-${i}`] = "Au moins 100 FCFA.";
      if (packCredits !== null && packPrice !== null && label) {
        const id = p.id ?? slug(label, taken);
        taken.add(id);
        saved.push({ id, label, credits: packCredits, price_fcfa: packPrice });
      }
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const value = { currency, access: { price_fcfa: price!, credits: credits! }, packs: saved };
    update.mutate({ key: "offers", value: value as unknown as Json }, {
      onSuccess: () => {
        setPacks(saved.map((p) => ({ id: p.id, label: p.label, credits: String(p.credits), price: String(p.price_fcfa) })));
        toast.success("Offres enregistrées. Les nouveaux prix s'appliquent aux prochains paiements.");
      },
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FieldGroup className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor="offer-currency">Monnaie</FieldLabel>
          <Select value={currency} onValueChange={(v) => setCurrency(v as Offers["currency"])}>
            <SelectTrigger id="offer-currency" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="XOF">FCFA de l'Ouest (XOF)</SelectItem>
              <SelectItem value="XAF">FCFA du Centre (XAF)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field data-invalid={!!errors.accessPrice}>
          <FieldLabel htmlFor="access-price">Prix de l'accès (FCFA)</FieldLabel>
          <Input id="access-price" inputMode="numeric" value={accessPrice} aria-invalid={!!errors.accessPrice}
            onChange={(e) => setAccessPrice(e.target.value)} />
          {errors.accessPrice && <FieldError>{errors.accessPrice}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.accessCredits}>
          <FieldLabel htmlFor="access-credits">Crédits offerts avec l'accès</FieldLabel>
          <Input id="access-credits" inputMode="numeric" value={accessCredits} aria-invalid={!!errors.accessCredits}
            onChange={(e) => setAccessCredits(e.target.value)} />
          {errors.accessCredits && <FieldError>{errors.accessCredits}</FieldError>}
        </Field>
      </FieldGroup>

      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">Packs de recharge</p>
        {packs.length === 0 && <p className="text-sm text-muted-foreground">Aucun pack : les membres ne peuvent pas recharger leur solde.</p>}
        {packs.map((pack, i) => (
          <div key={pack.id ?? `new-${i}`} className="grid grid-cols-[1fr_auto] gap-3 rounded-lg border p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
            <Field data-invalid={!!errors[`label-${i}`]} className="col-span-2 sm:col-span-1">
              <FieldLabel htmlFor={`pack-label-${i}`}>Nom</FieldLabel>
              <Input id={`pack-label-${i}`} value={pack.label} maxLength={40} onChange={(e) => setPack(i, { label: e.target.value })} />
              {errors[`label-${i}`] && <FieldError>{errors[`label-${i}`]}</FieldError>}
            </Field>
            <Field data-invalid={!!errors[`credits-${i}`]}>
              <FieldLabel htmlFor={`pack-credits-${i}`}>Crédits</FieldLabel>
              <Input id={`pack-credits-${i}`} inputMode="numeric" value={pack.credits} onChange={(e) => setPack(i, { credits: e.target.value })} />
              {errors[`credits-${i}`] && <FieldError>{errors[`credits-${i}`]}</FieldError>}
            </Field>
            <Field data-invalid={!!errors[`price-${i}`]}>
              <FieldLabel htmlFor={`pack-price-${i}`}>Prix (FCFA)</FieldLabel>
              <Input id={`pack-price-${i}`} inputMode="numeric" value={pack.price} onChange={(e) => setPack(i, { price: e.target.value })} />
              {errors[`price-${i}`] && <FieldError>{errors[`price-${i}`]}</FieldError>}
            </Field>
            <Button type="button" variant="ghost" size="icon" className="self-end" aria-label={`Retirer le pack ${pack.label}`}
              onClick={() => setPacks((all) => all.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {packs.length < 6 && (
          <Button type="button" variant="outline" onClick={() => setPacks((all) => [...all, { id: null, label: "", credits: "", price: "" }])}>
            <Plus /> Ajouter un pack
          </Button>
        )}
      </div>

      <Button type="submit" disabled={update.isPending}>{update.isPending ? "Enregistrement…" : "Enregistrer les offres"}</Button>
    </form>
  );
}

// 2. Price list in credits ----------------------------------------------------------------------

function knownKinds(costs: CreditCosts): string[] {
  return [...BILLABLE_JOB_KINDS, ...Object.keys(costs).filter((k) => !(BILLABLE_JOB_KINDS as readonly string[]).includes(k))];
}

function CostsForm({ costs }: { costs: CreditCosts }) {
  const update = useUpdateSetting();
  const kinds = useMemo(() => knownKinds(costs), [costs]);
  const initial = () => Object.fromEntries(kinds.map((k) => [k, costs[k] ? String(costs[k]) : ""]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => setValues(initial()), [costs]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const next: Record<string, number> = {};
    for (const kind of kinds) {
      const raw = values[kind]?.trim() ?? "";
      if (!raw) continue;
      const value = wholeNumber(raw, 1, 1_000_000);
      if (value === null) found[kind] = "Un entier de 1 à 1 000 000, ou vide.";
      else next[kind] = value;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update.mutate({ key: "credit_costs", value: next }, {
      onSuccess: () => toast.success("Barème enregistré. Il s'applique aux prochains lancements."),
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <ul className="divide-y rounded-lg border">
        {kinds.map((kind) => (
          <li key={kind} className="flex items-center justify-between gap-3 px-3 py-2">
            <label htmlFor={`cost-${kind}`} className="min-w-0 text-sm">
              {jobKindLabel(kind)}
              {errors[kind] && <span className="block text-xs text-destructive">{errors[kind]}</span>}
              {!values[kind]?.trim() && <span className="block text-xs text-muted-foreground">Non proposé</span>}
            </label>
            <Input id={`cost-${kind}`} inputMode="numeric" className="w-24 shrink-0 text-right" value={values[kind] ?? ""}
              aria-invalid={!!errors[kind]} onChange={(e) => setValues((v) => ({ ...v, [kind]: e.target.value }))} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        En crédits. Une génération sans prix n'est plus proposée aux membres. Un nouveau prix s'applique aux prochains
        lancements ; les générations en cours gardent leur réservation.
      </p>
      <Button type="submit" variant="outline" disabled={update.isPending}>
        {update.isPending ? "Enregistrement…" : "Enregistrer le barème"}
      </Button>
    </form>
  );
}

// 3. Margin simulator -------------------------------------------------------------------------

function Simulator({ costs, offers }: { costs: CreditCosts; offers: Offers }) {
  const update = useUpdateSetting();
  const kinds = Object.keys(costs).length > 0 ? knownKinds(costs).filter((k) => costs[k]) : [...BILLABLE_JOB_KINDS];
  const [kind, setKind] = useState(kinds[0]);
  const [credits, setCredits] = useState(String(costs[kinds[0]] ?? 1));
  const [providerCost, setProviderCost] = useState("");
  const [target, setTarget] = useState("60");

  const creditsValue = wholeNumber(credits, 1, 1_000_000);
  const costValue = wholeNumber(providerCost, 0, PRICE_MAX);
  const targetValue = wholeNumber(target, 0, 95);
  const rows = creditsValue !== null && costValue !== null ? simulateMargins(creditsValue, costValue, offers.packs) : [];
  const cheapest = cheapestSource(offers.packs);
  const minimum = costValue !== null && targetValue !== null ? minimumCredits(costValue, offers.packs, targetValue) : null;

  function apply() {
    if (creditsValue === null) return;
    update.mutate({ key: "credit_costs", value: { ...costs, [kind]: creditsValue } }, {
      onSuccess: () => toast.success(`${jobKindLabel(kind)} : ${formatCredits(creditsValue)} au barème.`),
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="sim-kind">Génération</FieldLabel>
          <Select value={kind} onValueChange={(v) => { setKind(v); setCredits(String(costs[v] ?? 1)); }}>
            <SelectTrigger id="sim-kind" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {kinds.map((k) => <SelectItem key={k} value={k}>{jobKindLabel(k)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="sim-provider-cost">Coût prestataire par génération (FCFA)</FieldLabel>
          <Input id="sim-provider-cost" inputMode="numeric" placeholder="Ex. 150" value={providerCost} onChange={(e) => setProviderCost(e.target.value)} />
          <FieldDescription>Ce que la génération vous coûte chez les prestataires, toutes étapes comprises.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="sim-credits">Prix simulé (crédits)</FieldLabel>
          <Input id="sim-credits" inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} />
          <FieldDescription>Barème actuel : {costs[kind] ? formatCredits(costs[kind]) : "non proposé"}.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="sim-target">Marge visée (%)</FieldLabel>
          <Input id="sim-target" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
      </FieldGroup>

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2 font-medium">Pack</th>
                <th className="px-2 py-2 text-right font-medium">Recette</th>
                <th className="px-2 py-2 text-right font-medium">Marge</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => {
                const pack = offers.packs.find((p) => p.id === row.id)!;
                return (
                  <tr key={row.id}>
                    <td className="px-2 py-2">
                      {row.label}
                      <span className="block text-xs text-muted-foreground">
                        {formatFcfa(Math.round(pack.price_fcfa / pack.credits))} le crédit
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{formatFcfa(row.revenue)}</td>
                    <td className={cn("px-2 py-2 text-right tabular-nums",
                      row.margin < 0 ? "text-destructive" : targetValue !== null && (row.rate ?? 0) < targetValue ? "text-amber-700 dark:text-amber-400" : "")}>
                      <span className="whitespace-nowrap">{row.margin < 0 ? "−" : ""}{formatFcfa(Math.abs(row.margin))}</span>
                      {row.rate !== null && <span className="block text-xs">{row.rate < 0 ? "−" : ""}{Math.abs(row.rate)} %</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {minimum !== null && cheapest && (
        <p className="text-sm">
          Pour garder au moins {target} % de marge même sur le crédit le moins cher ({cheapest.label}), facturez au
          moins <strong>{formatCredits(minimum)}</strong>.
          {creditsValue !== minimum && (
            <Button type="button" variant="link" className="h-auto px-1 py-0" onClick={() => setCredits(String(minimum))}>
              Simuler ce prix
            </Button>
          )}
        </p>
      )}

      <Button type="button" variant="outline" onClick={apply}
        disabled={update.isPending || creditsValue === null || creditsValue === costs[kind]}>
        {creditsValue === null ? "Indiquez un prix en crédits" : `Mettre ${formatCredits(creditsValue)} au barème`}
      </Button>
    </div>
  );
}

export function OffersPanel() {
  const offers = useOffers();
  const costs = useCreditCosts();
  if (offers.isPending || costs.isPending) return <Skeleton className="h-64 w-full" />;
  if (offers.isError || costs.isError) return <p className="text-sm text-destructive">Les offres n'ont pas pu être chargées.</p>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Prix de l'accès et packs</CardTitle>
          <CardDescription>
            Montants en FCFA, entiers. Le serveur relit ces prix à chaque paiement : rien n'est vendu tant qu'ils ne
            sont pas enregistrés.
          </CardDescription>
        </CardHeader>
        <CardContent><OffersForm offers={offers.data} key={JSON.stringify(offers.data)} /></CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Simulateur de marge</CardTitle>
          <CardDescription>Saisissez un coût prestataire pour voir la marge de chaque pack, avant de toucher au barème.</CardDescription>
        </CardHeader>
        <CardContent>
          {offers.data && offers.data.packs.length > 0
            ? <Simulator costs={costs.data} offers={offers.data} />
            : <p className="text-sm text-muted-foreground">Enregistrez au moins un pack pour simuler une marge.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Barème des crédits</CardTitle>
          <CardDescription>Le coût de chaque génération, affiché aux membres avant chaque action.</CardDescription>
        </CardHeader>
        <CardContent><CostsForm costs={costs.data} /></CardContent>
      </Card>
    </div>
  );
}
