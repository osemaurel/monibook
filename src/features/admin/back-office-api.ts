import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsKeys } from "@/features/settings/public-settings";
import type { Json } from "@/lib/database.types";
import { queryKeys } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";

// Every write here goes through an admin database function: checked (admin only, shapes, reasons),
// atomic and written to audit_log on the server.

const ADMIN_ERRORS: Record<string, string> = {
  admin_only: "Action réservée aux administrateurs.",
  invalid_setting: "Ces valeurs sont refusées : vérifiez les montants et les champs.",
  unknown_provider: "Ce prestataire n'existe pas pour ce service.",
  reason_required: "Indiquez un motif d'au moins 5 caractères.",
  cannot_block_admin: "Un administrateur ne peut pas être bloqué (ni vous-même).",
  insufficient_credits: "Le solde ne peut pas devenir négatif : retirez au plus le solde disponible.",
  invalid_amount: "Indiquez un nombre entier de crédits, différent de zéro.",
  idempotency_conflict: "Cet ajustement a déjà été enregistré avec d'autres valeurs. Rouvrez le formulaire.",
  profile_not_found: "Ce compte est introuvable.",
};

export function adminError(error: { message?: string } | null): Error {
  const code = error?.message?.match(/^[a-z_]+$/)?.[0];
  return new Error((code && ADMIN_ERRORS[code]) ?? "L'opération a échoué. Veuillez réessayer.");
}

export const backOfficeKeys = {
  providers: ["admin", "providers"] as const,
  users: (search: string, page: number) => ["admin", "users", search, page] as const,
  usersAll: ["admin", "users"] as const,
  monitoring: ["admin", "monitoring"] as const,
};

export type SettingKey = "credit_costs" | "offers" | "modules" | "providers" | "channels" | "legal";

const PUBLIC_CACHE: Partial<Record<SettingKey, readonly unknown[]>> = {
  credit_costs: queryKeys.creditCosts,
  offers: settingsKeys.offers,
  modules: settingsKeys.modules,
  legal: settingsKeys.legal,
};

export function useUpdateSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { key: SettingKey; value: Json }) => {
      const { error } = await supabase.rpc("admin_update_setting", { p_key: args.key, p_value: args.value });
      if (error) throw adminError(error);
    },
    onSuccess: (_, args) => {
      const cached = PUBLIC_CACHE[args.key];
      if (cached) queryClient.invalidateQueries({ queryKey: cached });
      if (args.key === "providers" || args.key === "channels") {
        queryClient.invalidateQueries({ queryKey: backOfficeKeys.providers });
        queryClient.invalidateQueries({ queryKey: ["payments", "availability"] });
      }
    },
  });
}

export interface ProviderSettings {
  catalog: Record<string, string[]>;
  active: Record<string, string>;
}

export function useProviderSettings() {
  return useQuery({
    queryKey: backOfficeKeys.providers,
    queryFn: async (): Promise<ProviderSettings> => {
      const { data, error } = await supabase.rpc("admin_provider_settings");
      if (error) throw adminError(error);
      const value = (data ?? {}) as { catalog?: Record<string, string[]>; active?: Record<string, string> };
      return { catalog: value.catalog ?? {}, active: value.active ?? {} };
    },
  });
}

export interface AdminUser {
  id: string;
  email: string;
  display_name: string | null;
  has_access: boolean;
  blocked_at: string | null;
  blocked_reason: string | null;
  is_admin: boolean;
  available: number;
  created_at: string;
  last_sign_in_at: string | null;
}

export const USERS_PAGE = 20;

export function useAdminUsers(search: string, page: number) {
  return useQuery({
    queryKey: backOfficeKeys.users(search, page),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_users", {
        p_search: search,
        p_limit: USERS_PAGE,
        p_offset: page * USERS_PAGE,
      });
      if (error) throw adminError(error);
      const rows = data ?? [];
      return {
        users: rows.map((row): AdminUser => ({ ...row, available: Number(row.available) })),
        total: rows.length > 0 ? Number(rows[0].total) : 0,
      };
    },
  });
}

function useUserAction<T>(run: (args: T) => PromiseLike<{ error: { message?: string } | null }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: T) => {
      const { error } = await run(args);
      if (error) throw adminError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: backOfficeKeys.usersAll }),
  });
}

export function useSetBlocked() {
  return useUserAction((args: { userId: string; blocked: boolean; reason: string }) =>
    supabase.rpc("admin_set_blocked", { p_user_id: args.userId, p_blocked: args.blocked, p_reason: args.reason })
  );
}

export function useSetAccess() {
  return useUserAction((args: { userId: string; hasAccess: boolean; reason: string }) =>
    supabase.rpc("admin_set_access", { p_user_id: args.userId, p_has_access: args.hasAccess, p_reason: args.reason })
  );
}

/** The key is drawn when the form opens: sending the same adjustment twice records it once. */
export function useAdjustCredits() {
  return useUserAction((args: { userId: string; amount: number; reason: string; idempotencyKey: string }) =>
    supabase.rpc("admin_adjust_credits", {
      p_user_id: args.userId,
      p_amount: args.amount,
      p_reason: args.reason,
      p_idempotency_key: args.idempotencyKey,
    })
  );
}

export interface Monitoring {
  failed_jobs_24h: { kind: string; error_code: string | null; count: number; last_at: string }[];
  jobs_24h: { done: number; failed: number };
  stuck_jobs: { id: string; kind: string; status: string; run_after: string; heartbeat_at: string | null; created_at: string }[];
  crons: { jobname: string; schedule: string; active: boolean; last_run: string | null; failures_24h: number; last_error: string | null }[];
  payments: { pending_over_1h: number; paid_24h: number; failed_24h: number };
  webhooks_24h: { verified: number; rejected: number; last_at: string | null };
  emails: { waiting: number; failed: number; oldest_waiting: string | null };
  tickets_open: number;
}

export function useMonitoring() {
  return useQuery({
    queryKey: backOfficeKeys.monitoring,
    refetchInterval: 60_000,
    queryFn: async (): Promise<Monitoring> => {
      const { data, error } = await supabase.rpc("admin_monitoring");
      if (error) throw adminError(error);
      return data as unknown as Monitoring;
    },
  });
}
