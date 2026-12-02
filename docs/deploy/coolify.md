# Deploying Sulong on Coolify

One Docker Compose resource runs three containers: `postgres`, `api` (Rust) and `web` (Next.js).
Only `web` gets a public domain. The browser calls same-origin `/api/*` and Next.js forwards it
to `http://api:8080` on the internal network.

| File | What it is |
|---|---|
| `docker-compose.yml` (repo root) | The Coolify stack |
| `apps/api/Dockerfile` | API image. Build context is the repo root; migrations and seed SQL are compiled in |
| `apps/web/Dockerfile` | Web image. Next.js standalone server, build context is the repo root |
| `.env.production.example` | Every production variable, explained |
| `.dockerignore` | Keeps `node_modules`, `target`, `.next`, `.env` files and dev data out of builds |

## First deploy

1. Coolify: **New Resource > Public/Private Repository**, pick this repo and branch.
2. Build pack: **Docker Compose**. Compose file location: `/docker-compose.yml`.
3. On the `web` service, set the **Domain** (for example `https://sulong.example.com`).
   Coolify generates `SERVICE_FQDN_WEB_3000` / `SERVICE_URL_WEB` from it.
4. **Environment Variables**: copy what you need from `.env.production.example` (repo root;
   every variable is explained there). The minimum:
   - `BOOTSTRAP_ADMIN_EMAIL`: your admin email.
   - `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`: so verify-email and
     password-reset emails are actually sent.
   Coolify generates the database user/password and `SERVICE_PASSWORD_ADMIN` itself.
5. Deploy. The API applies database migrations on every start, then creates the first admin.

## The first admin account

**Automatic (recommended for the first deploy).** With `BOOTSTRAP_ADMIN_EMAIL` set, the API
creates that admin on start, but only while no admin exists yet. The password is
`SERVICE_PASSWORD_ADMIN` in Coolify's Environment tab. Sign in at `https://your-domain/sign-in`;
you land in the admin area (`/admin`). Once any admin exists, these two values are ignored, so
changing them later does nothing.

**Manual, or recovering a locked-out admin.** Coolify > your resource > **api** container >
**Terminal**:

```sh
sulong-api create-admin you@yourdomain.com --name "Your Name"
# type the password (10+ characters), press Enter
```

It creates the admin, or, if the email already has an account, makes it an admin with the new
password and signs out its old sessions. Run it again any time you need to reset an admin.

## Startup safety checks

With `APP_ENV=production` (the image default) the API **refuses to start** when:
- `APP_ORIGIN` / the domain is not `https://`. Set an https domain on the web service first.
- `COOKIE_SECURE` is false.
- `SEED_SAMPLE_DATA=true` (use `APP_ENV=staging` for a demo server with sample content).
- `BOOTSTRAP_ADMIN_PASSWORD` is the example password `change-me-now-please`.
- The first-admin values are set but invalid (bad email, password under 10 characters).

It only **warns** (in the api logs) when SMTP is not configured. The reason is printed in the
api container log. To check a set of values without starting the server, run
`sulong-api check-config` in the api terminal.

## Good to know

- **Database data** lives in the `sulong-pgdata` volume. Turn on Coolify's scheduled backups for it.
- **Changing the domain**: redeploy so the API picks up the new `SERVICE_URL_WEB` (used in
  verify-email and reset-password links).
- **API_ORIGIN is a build argument**, not a runtime variable: Next.js bakes the `/api/*`
  forwarding target into the build. It stays `http://api:8080` unless you rename the service.
- **Health checks**: API `GET /healthz`, web `GET /`. `web` waits for a healthy `api`, which waits
  for a healthy `postgres`.
- **Shutdown**: the API finishes in-flight requests on SIGTERM, so redeploys don't cut requests.
- **Using Neon instead of the bundled Postgres**: remove the `postgres` service and the
  `depends_on` on it, and set `DATABASE_URL` on `api` to the Neon URL (`?sslmode=require`).
- **Local run of the same stack**: create a `.env` with `SERVICE_PASSWORD_POSTGRES=...`,
  `COOKIE_SECURE=false`, then `docker compose up --build` and publish port 3000
  (or use `infrastructure/docker-compose.yml` for the hot-reload dev stack).
