# Deploying Sulong on Coolify

One Docker Compose resource runs two containers, `api` (Rust) and `web` (Next.js). The database
is a separate **Postgres resource** in Coolify, reached through one `DATABASE_URL`.
Only `web` gets a public domain. The browser calls same-origin `/api/*` and Next.js forwards it
to `http://api:8080` on the internal network.

## Env files: which is which

| File | Used by | In git? |
|---|---|---|
| `.env.production` (repo root) | **Production.** Every production setting. Paste it all into Coolify | No (ignored) |
| `apps/api/.env` | Local development only (`cargo run`) | No (ignored) |
| `apps/api/.env.example` | Template for a new developer's `apps/api/.env` | Yes |

That's all. Production never reads `apps/api/.env`, and development never reads `.env.production`.

## First deploy

1. Coolify: **New Resource > Public/Private Repository**, pick this repo and branch.
2. Build pack: **Docker Compose**. Compose file location: `/docker-compose.yml`.
3. **Advanced** > turn on **Connect To Predefined Network**, so the api can reach the Postgres
   resource by its hostname.
4. On the **web** service, set the **Domain**, for example `https://sulong.example.com`.
5. In `.env.production`, set `APP_ORIGIN` to that same domain and `BOOTSTRAP_ADMIN_EMAIL`
   to your email.
6. Coolify > **Environment Variables** > **Developer view**: paste the whole `.env.production`.
7. Deploy. The API applies the database migrations and creates your admin account.
8. Sign in at `https://your-domain/sign-in` with `BOOTSTRAP_ADMIN_EMAIL` and
   `BOOTSTRAP_ADMIN_PASSWORD`, then change the password in the app.

## What's in `.env.production`

| Group | Variables | Notes |
|---|---|---|
| Site | `APP_ORIGIN`, `APP_ENV` | `APP_ORIGIN` must be your https domain; `APP_ENV=production` |
| Database | `DATABASE_URL` | The Postgres resource's internal URL: `postgres://USER:PASSWORD@HOST:5432/sulong` |
| First admin | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | Used only while no admin exists |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | Gmail with an app password. Without SMTP, reset/verify links only go to the api log |
| Defaults | `SEED_SAMPLE_DATA=false`, `COOKIE_SECURE=true`, `APP_TZ_OFFSET_MINUTES=480`, `DB_MAX_CONNECTIONS=10`, `RUST_LOG` | Leave as is |

## Recovering or adding an admin

Coolify > your resource > **api** container > **Terminal**:

```sh
sulong-api create-admin you@yourdomain.com --name "Your Name"
# type the password (10+ characters), press Enter
```

It creates the admin. If the email already has an account, it makes it an admin with the new
password and signs out its old sessions.

## Startup safety checks

With `APP_ENV=production` the API **refuses to start**, and prints why in the api log, when:
- `APP_ORIGIN` is not `https://`, or `COOKIE_SECURE` is false.
- `SEED_SAMPLE_DATA=true`. For a demo server with sample content use `APP_ENV=staging`.
- `BOOTSTRAP_ADMIN_PASSWORD` is the dev example `change-me-now-please`, or the admin email or
  password is invalid.

The deploy also stops early if `DATABASE_URL` or `APP_ORIGIN` is missing. Check a set of
values without starting the server: `sulong-api check-config` in the api terminal.

## Good to know

- **Database backups**: turn on scheduled backups on the Postgres resource in Coolify.
- **Changing the domain**: update both the web service domain and `APP_ORIGIN`, then redeploy.
- **API_ORIGIN** (`http://api:8080`) is baked into the web image at build time by
  `docker-compose.yml`; it's not something you set.
- **Health checks**: API `GET /healthz`, web `GET /`. `web` waits for a healthy `api`.
- **Another database (Neon etc.)**: just change `DATABASE_URL` (add `?sslmode=require` for Neon).
- **Plain Docker host** (no Coolify): `docker compose --env-file .env.production up --build -d`,
  with a reverse proxy providing HTTPS in front of port 3000.
