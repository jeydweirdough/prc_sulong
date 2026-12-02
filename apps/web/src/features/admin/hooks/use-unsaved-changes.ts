"use client";

import * as React from "react";
import { ADMIN_FEEDBACK } from "@/shared/content";

/**
 * Unsaved-changes protection for admin editors.
 *
 * - `beforeunload` covers reloads, tab closes and external navigation.
 * - In-app navigation: the App Router has no blocking API, so a capture-phase click
 *   listener confirms before any same-origin link inside the document is followed.
 *   Links inside the editor's own form are unaffected only if they do not navigate.
 */
const dirtyEditors = new Set<symbol>();

export function hasUnsavedChanges(): boolean {
  return dirtyEditors.size > 0;
}

/** Returns true when it is fine to leave (nothing dirty, or the user confirmed). */
export function confirmLeave(): boolean {
  if (!hasUnsavedChanges()) return true;
  const ok = window.confirm(ADMIN_FEEDBACK.unsaved);
  if (ok) dirtyEditors.clear();
  return ok;
}

export function useUnsavedChanges(dirty: boolean) {
  const key = React.useRef<symbol>(Symbol("editor"));
  React.useEffect(() => {
    const k = key.current;
    if (dirty) dirtyEditors.add(k);
    else dirtyEditors.delete(k);
    return () => {
      dirtyEditors.delete(k);
    };
  }, [dirty]);

  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
}

/** Mounted once by the admin shell: guards in-app link clicks while any editor is dirty. */
export function useLinkGuard() {
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!hasUnsavedChanges() || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!confirmLeave()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
