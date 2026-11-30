import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { functionError } from "@/features/jobs/use-jobs";
import type { Enums } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

// Buying goes through the payments Edge Function: the price is read on the server and the wallet is
// credited only when the provider's verified webhook confirms the payment. The browser never credits.

export const paymentKeys = {
  availability: ["payments", "availability"] as const,
  one: (id: string) => ["payments", "one", id] as const,
};

/** Whether online payment is configured right now. Nothing to buy is shown otherwise. */
export function usePaymentAvailability() {
  return useQuery({
    queryKey: paymentKeys.availability,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<{ available: boolean }>("payments", {
        body: { action: "status" },
      });
      if (error) throw error;
      return data?.available === true;
    },
  });
}

const KEY_PREFIX = "monibook:payment-key:";

// One idempotency key per offer until that payment is settled: a double click, a retry or a return
// from the payment page reuses the same payment instead of opening a second one.
function idempotencyKey(offer: string): string {
  try {
    const stored = sessionStorage.getItem(KEY_PREFIX + offer);
    if (stored) return stored;
  } catch {
    // Storage blocked: a key for this attempt only.
  }
  const key = crypto.randomUUID();
  try {
    sessionStorage.setItem(KEY_PREFIX + offer, key);
  } catch {
    // Storage blocked.
  }
  return key;
}

function forgetKey(offer: string) {
  try {
    sessionStorage.removeItem(KEY_PREFIX + offer);
  } catch {
    // Storage blocked.
  }
}

interface CheckoutAnswer {
  payment_id: string;
  checkout_url?: string;
  status?: "paid";
}

/** Opens the payment page for an offer ("access" or "pack:<id>"). */
export function useCheckout() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async (offer: string): Promise<CheckoutAnswer> => {
      const { data, error } = await supabase.functions.invoke<CheckoutAnswer>("payments", {
        body: { action: "checkout", offer, idempotency_key: idempotencyKey(offer) },
      });
      if (error || !data) {
        const { code, message } = await functionError(error);
        // A closed or unusable payment is forgotten: the next attempt opens a new one.
        if (code === "payment_closed" || code === "idempotency_conflict" || code === "payment_unavailable") {
          forgetKey(offer);
        }
        throw new Error(message);
      }
      return data;
    },
    onSuccess: (data, offer) => {
      if (data.checkout_url && new URL(data.checkout_url).protocol === "https:") {
        window.location.assign(data.checkout_url);
        return;
      }
      forgetKey(offer);
      navigate(`/paiement/retour?paiement=${data.payment_id}`);
    },
  });
}

export interface PaymentView {
  id: string;
  label: string;
  amount_fcfa: number;
  credits: number;
  grants_access: boolean;
  status: Enums<"payment_status">;
  failure_reason: string | null;
  created_at: string;
  paid_at: string | null;
}

const FOLLOW_FOR_MS = 15 * 60_000;

/** One of the user's payments, followed while the provider has not confirmed it. */
export function usePayment(id: string | null) {
  return useQuery({
    queryKey: paymentKeys.one(id ?? ""),
    enabled: id !== null,
    queryFn: async (): Promise<PaymentView | null> => {
      const { data, error } = await supabase
        .from("payments")
        .select("id, label, amount_fcfa, credits, grants_access, status, failure_reason, created_at, paid_at")
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: (query) => {
      const payment = query.state.data;
      if (!payment || payment.status !== "pending") return false;
      return Date.now() - new Date(payment.created_at).getTime() < FOLLOW_FOR_MS ? 4000 : false;
    },
  });
}

export function paymentSettled(offer: string) {
  forgetKey(offer);
}
