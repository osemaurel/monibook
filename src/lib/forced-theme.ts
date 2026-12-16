import { useLayoutEffect, useSyncExternalStore } from "react";

/*
 * A screen can impose its theme while it is shown, whatever the visitor chose: the theme provider reads
 * this value as its forced theme, and the visitor's choice comes back when the screen goes away.
 */

type Theme = "light" | "dark";

let forced: Theme | undefined;
const listeners = new Set<() => void>();

function setForced(theme: Theme | undefined) {
  forced = theme;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The theme imposed by the screen on display, if any (for the theme provider). */
export function useImposedTheme(): Theme | undefined {
  return useSyncExternalStore(subscribe, () => forced);
}

/** Imposes `theme` for as long as the calling screen is mounted. */
export function useImposeTheme(theme: Theme) {
  useLayoutEffect(() => {
    setForced(theme);
    return () => setForced(undefined);
  }, [theme]);
}
