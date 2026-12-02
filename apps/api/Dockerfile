# syntax=docker/dockerfile:1
# Sulong API (Rust/axum). Build context is the REPO ROOT, because the binary embeds
# database/migrations (sqlx::migrate!) and database/seeds/dev_sample.sql at compile time:
#   docker build -f apps/api/Dockerfile -t sulong-api .
# Migrations run automatically on every start. Coolify: see docker-compose.yml at the repo root.

ARG RUST_VERSION=1

# ---------- build ----------
FROM rust:${RUST_VERSION}-bookworm AS build
WORKDIR /src

# 1) Dependencies only, so code changes don't rebuild the whole crate graph.
COPY apps/api/Cargo.toml apps/api/Cargo.lock apps/api/
RUN mkdir -p apps/api/src \
    && echo 'fn main() {}' > apps/api/src/main.rs \
    && echo '' > apps/api/src/lib.rs \
    && cargo build --release --locked --manifest-path apps/api/Cargo.toml \
    && rm -rf apps/api/src \
              apps/api/target/release/sulong-api* \
              apps/api/target/release/deps/sulong_api* apps/api/target/release/deps/libsulong_api* \
              apps/api/target/release/.fingerprint/sulong-api-*

# 2) The real sources plus the SQL the binary embeds.
COPY database/migrations database/migrations
COPY database/seeds database/seeds
COPY apps/api/src apps/api/src
# Touch the sources: a git checkout's file times can be OLDER than the placeholder build above,
# and Cargo would then ship the empty placeholder binary (starts, prints nothing, exits 0).
# The --help check fails the build if the binary is not the real API.
RUN find apps/api/src database -type f -exec touch {} + \
    && cargo build --release --locked --manifest-path apps/api/Cargo.toml --bin sulong-api \
    && strip apps/api/target/release/sulong-api \
    && apps/api/target/release/sulong-api --help | grep -q create-admin

# ---------- runtime ----------
FROM debian:bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --no-create-home sulong

COPY --from=build /src/apps/api/target/release/sulong-api /usr/local/bin/sulong-api

USER 10001
ENV APP_ENV=production \
    API_BIND=0.0.0.0:8080 \
    COOKIE_SECURE=true \
    TRUST_PROXY=true \
    RUST_LOG=sulong_api=info,tower_http=info

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1

CMD ["sulong-api"]
