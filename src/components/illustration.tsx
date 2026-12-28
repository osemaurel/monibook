import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { IllustrationImage } from "./illustrations";

/** A decorative picture: lazy, light, and silent for screen readers. */
export function Illustration({ image, sizes, className }: {
  image: IllustrationImage;
  /** Width the picture takes on screen, so the browser picks the lighter file when it can. */
  sizes: string;
  className?: string;
}) {
  return (
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn("pointer-events-none bg-muted object-cover", className)}
    />
  );
}

/** An empty list: a picture, a short line, and the action that fills it when there is one. */
export function EmptyState({ image, title, children, action, className }: {
  /** Left out where the box only holds its text. */
  image?: IllustrationImage;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-card border bg-card p-4 pb-6 text-center shadow-card", className)}>
      {image && <Illustration image={image} sizes="320px" className="mb-2 aspect-video w-full max-w-80 rounded-xl" />}
      {title && <p className="text-lead font-semibold">{title}</p>}
      <p className="max-w-md text-body text-muted-foreground">{children}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
