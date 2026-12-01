import { CircleHelp, Coins, LogOut, Moon, ShieldCheck, Sun, Zap } from "lucide-react";
import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { DropdownMenu } from "radix-ui";
import { useIsAdmin } from "@/features/admin/api";
import { useProfile } from "@/features/auth/use-profile";
import { useBalance } from "@/features/credits/use-credits";
import { usePaymentAvailability } from "@/features/payments/api";
import { formatCredits } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

const itemClass =
  "flex h-8 cursor-default items-center gap-2.5 rounded-md px-2 text-body text-white outline-none select-none data-highlighted:bg-white/8 [&_svg]:size-4 [&_svg]:shrink-0";

function Separator() {
  return <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-white/10" />;
}

/** The account menu, opened from the avatar: credits, theme, administration, help, sign out. */
export function AccountMenu({ children, side = "right" }: { children: ReactNode; side?: "right" | "bottom" }) {
  const navigate = useNavigate();
  const profile = useProfile();
  const balance = useBalance();
  const isAdmin = useIsAdmin();
  const payments = usePaymentAvailability();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={side}
          align="end"
          sideOffset={8}
          className="z-50 w-[280px] rounded-xl bg-surface-floating p-1.5 text-white shadow-floating ring-1 ring-white/10"
        >
          <DropdownMenu.Item className={cn(itemClass, "h-auto py-1.5")} onSelect={() => navigate("/credits")}>
            <Coins className="text-[#5c9dff]" />
            <span className="flex flex-col">
              <span className="text-[#5c9dff]">
                {balance.data ? `${formatCredits(balance.data.available)} disponibles` : "Crédits"}
              </span>
              <span className="text-caption text-white/55">Voir l'historique</span>
            </span>
          </DropdownMenu.Item>
          <Separator />
          <div className="flex h-10 items-center gap-2.5 px-2 text-body">
            <span className="flex size-6 items-center justify-center rounded-md bg-white/10 text-micro font-bold">
              {initials(profile.data?.display_name)}
            </span>
            <span className="truncate">{profile.data?.display_name ?? "Mon compte"}</span>
          </div>
          <Separator />
          <DropdownMenu.Item className={itemClass} onSelect={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun className="text-white/70" /> : <Moon className="text-white/70" />}
            {dark ? "Thème clair" : "Thème sombre"}
          </DropdownMenu.Item>
          {payments.data && (
            <DropdownMenu.Item className={cn(itemClass, "text-[#5c9dff]")} onSelect={() => navigate("/credits")}>
              <Zap />
              Acheter des crédits
            </DropdownMenu.Item>
          )}
          {isAdmin.data && (
            <DropdownMenu.Item className={itemClass} onSelect={() => navigate("/admin")}>
              <ShieldCheck className="text-white/70" />
              Administration
            </DropdownMenu.Item>
          )}
          <Separator />
          <DropdownMenu.Item className={itemClass} onSelect={() => navigate("/support")}>
            <CircleHelp className="text-white/70" />
            Aide et support
          </DropdownMenu.Item>
          <Separator />
          <DropdownMenu.Item className={cn(itemClass, "text-[#ff6369]")} onSelect={() => supabase.auth.signOut()}>
            <LogOut />
            Se déconnecter
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
