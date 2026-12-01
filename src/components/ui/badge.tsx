import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

// Chips: 24 px, 8 px corners, a hairline border, caption text.
const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit min-w-0 shrink-0 items-center justify-center gap-1 overflow-hidden rounded-lg border px-2 text-caption whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-foreground [a]:hover:bg-muted",
        outline: "border-border bg-card text-foreground [a]:hover:bg-muted",
        secondary: "border-transparent bg-muted text-foreground [a]:hover:bg-secondary",
        solid: "h-5 rounded-full border-transparent bg-brand-solid px-1.5 text-micro font-bold text-brand-solid-foreground",
        success: "border-border bg-card text-foreground before:size-1.5 before:rounded-full before:bg-success",
        destructive: "border-transparent bg-destructive/10 text-destructive dark:bg-destructive/20",
        ghost: "border-transparent hover:bg-muted",
        link: "border-transparent text-brand-ink underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
