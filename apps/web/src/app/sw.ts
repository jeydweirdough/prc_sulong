/// <reference lib="webworker" />
/**
 * Sulong service worker (Serwist).
 * - Precaches the app shell build output and the offline fallback page.
 * - API GETs: network first, falling back to the last cached copy so learners can
 *   see their data offline ("Showing data from 8:42 PM"). Auth is never cached.
 * - Documents that fail offline fall back to /~offline.
 */
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const apiCaching: RuntimeCaching[] = [
  {
    // CSRF tokens are per-session; never serve one from cache. /auth/me may be cached so the shell opens offline.
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/api/v1/auth/csrf",
    handler: new NetworkOnly(),
  },
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"),
    method: "GET",
    handler: new NetworkFirst({
      cacheName: "sulong-api",
      networkTimeoutSeconds: 6,
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 })],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [...apiCaching, ...defaultCache],
  fallbacks: {
    entries: [{ url: "/~offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
