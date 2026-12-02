# syntax=docker/dockerfile:1
# Sulong web (Next.js, pnpm monorepo). Build context is the REPO ROOT:
#   docker build -f apps/web/Dockerfile --build-arg API_ORIGIN=http://api:8080 -t sulong-web .
# Output is Next.js "standalone": a small Node server with only the files it needs.
#
# API_ORIGIN is baked in at BUILD time (Next.js compiles rewrites into the build), so it must
# point at the API as seen from inside the web container (in docker-compose: http://api:8080).

ARG NODE_VERSION=22

# ---------- base ----------
FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

# ---------- deps ----------
FROM base AS deps
# Only manifests first, so installs are cached until a lockfile or package.json changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @sulong/web...

# ---------- build ----------
FROM base AS build
ARG API_ORIGIN=http://api:8080
ARG NEXT_PUBLIC_BUILD_ID
ENV API_ORIGIN=${API_ORIGIN} \
    NEXT_PUBLIC_BUILD_ID=${NEXT_PUBLIC_BUILD_ID} \
    NEXT_OUTPUT=standalone \
    NODE_ENV=production
COPY --from=deps /repo ./
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @sulong/web build

# ---------- runtime ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app

# Standalone server (keeps the monorepo layout: apps/web/server.js), plus static assets.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
