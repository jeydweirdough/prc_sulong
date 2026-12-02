/**
 * Serves the Serwist service worker (Turbopack-compatible). Static files only:
 * this route builds and serves /serwist/sw.js; it contains no business logic.
 */
import { createSerwistRoute } from "@serwist/turbopack";

const revision = process.env.NEXT_PUBLIC_BUILD_ID ?? `${Date.now()}`;

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
  additionalPrecacheEntries: [{ url: "/~offline", revision }],
});
