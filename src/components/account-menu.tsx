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
  "flex h-8 cursor-default items-center gap-2.5 rounded-md px-2 text-body text-popover-foreground outline-none select-none data-highlighted:bg-ghost-hover [&_svg]:size-4 [&_svg]:shrink-0";

function Separator() {
  return <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-border" />;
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
          className="z-50 w-[280px] rounded-xl bg-popover p-1.5 text-popover-foreground shadow-floating ring-1 ring-border"
        >
          <DropdownMenu.Item className={cn(itemClass, "h-auto py-1.5")} onSelect={() => navigate("/credits")}>
            <Coins className="text-brand-ink" />
            <span className="flex flex-col">
              <span className="font-medium text-brand-ink">
                {balance.data ? `${formatCredits(balance.data.available)} disponibles` : "Crédits"}
              </span>
              <span className="text-caption text-muted-foreground">Voir l'historique</span>
            </span>
          </DropdownMenu.Item>
          <Separator />
          <div className="flex h-10 items-center gap-2.5 px-2 text-body">
            <span className="flex size-6 items-center justify-center rounded-md bg-secondary text-micro font-bold text-secondary-foreground">
              {initials(profile.data?.display_name)}
            </span>
            <span className="truncate">{profile.data?.display_name ?? "Mon compte"}</span>
          </div>
          <Separator />
          <DropdownMenu.Item className={itemClass} onSelect={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun className="text-muted-foreground" /> : <Moon className="text-muted-foreground" />}
            {dark ? "Thème clair" : "Thème sombre"}
          </DropdownMenu.Item>
          {payments.data && (
            <DropdownMenu.Item className={cn(itemClass, "text-brand-ink")} onSelect={() => navigate("/credits")}>
              <Zap />
              Acheter des crédits
            </DropdownMenu.Item>
          )}
          {isAdmin.data && (
            <DropdownMenu.Item className={itemClass} onSelect={() => navigate("/admin")}>
              <ShieldCheck className="text-muted-foreground" />
              Administration
            </DropdownMenu.Item>
          )}
          <Separator />
          <DropdownMenu.Item className={itemClass} onSelect={() => navigate("/support")}>
            <CircleHelp className="text-muted-foreground" />
            Aide et support
          </DropdownMenu.Item>
          <Separator />
          <DropdownMenu.Item className={cn(itemClass, "text-destructive")} onSelect={() => supabase.auth.signOut()}>
            <LogOut />
            Se déconnecter
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
