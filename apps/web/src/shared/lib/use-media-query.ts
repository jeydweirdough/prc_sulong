"use client";

import * as React from "react";

/**
 * Subscribes to a CSS media query. `serverValue` is used during SSR and hydration, so pick the
 * layout most visitors of the screen get (admin screens default to wide).
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Tailwind `md` and up (768 px): tables show every column, filters sit inline. */
export const useIsWide = () => useMediaQuery("(min-width: 768px)", true);
