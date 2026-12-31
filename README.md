# OmniGetel Router

OmniGetel Router is a self-hosted LLM gateway and administration panel. It puts many OpenAI-compatible providers behind one local API, tries combo models **one at a time in order** (never as a simultaneous race), and moves to the next model when one fails, has no API key, or belongs to a hidden provider.

The interface is available in **English** and **Portuguese (Brazil)**. English is the default; use the language selector on the login screen or in the panel header.

## Approximately 200 million free tokens per day

The bundled catalog was assembled from providers with free tiers. Based on the quotas observed when the catalog was prepared, the known recurring allowances add up to approximately:

- **194 million tokens/day** from explicit daily or weekly quotas;
- **about 196 million tokens/day** after spreading known monthly allowances across the month;
- **roughly 200–240 million tokens/day in practice** when request-limited providers are also used well through the combos.

This is an **estimate, not a guarantee**. You must create your own account and API key with each provider you want to use. Providers can change quotas, models, rate limits, regions, eligibility rules, or free plans at any time. Some models require a paid plan even when the provider also has a free tier. One-time signup credits are not included in the recurring estimate above.

## Fixed catalog included

A fresh installation starts with a clean, fixed catalog and **no personal data**:

- **46 fixed providers** with names, prefixes, API base URLs, logos, banners, and website/sign-up links;
- **170 fixed models**;
- **23 fixed combos**, organized by model family and version;
- **no provider API keys**;
- **no gateway keys**;
- **no users besides the bootstrap administrator**;
- **no logs, audit history, knowledge files, or saved conversations**.

Fixed providers, fixed models, and fixed combos cannot be deleted from the panel or through the state API. For a fixed provider, you only add your own API key. You can also hide a provider: hidden providers are skipped by every combo. If a provider has no API key, its models are skipped automatically and the combo continues with the next available provider.

You are not limited to the bundled catalog:

- add your own providers;
- add or import models for custom providers;
- create your own combos;
- duplicate a fixed combo and edit the copy;
- hide fixed models or fixed providers when you do not want them used.

## Main features

- OpenAI-compatible endpoints:
  - `GET /v1/models`
  - `POST /v1/chat/completions`
  - `POST /v1/responses`
  - `POST /v1/completions`
  - `POST /v1/embeddings`
- Anthropic-compatible endpoints:
  - `POST /v1/messages`
  - `POST /v1/messages/count_tokens`
- Sequential fallback combos with providers interleaved to avoid repeated providers back-to-back where possible.
- Vision bridge: image requests sent to a text-only model/combo can be described by the configured vision combo, then answered by the original model.
- Markdown knowledge base linked to combos.
- Token saver for repeated context, with permanent savings statistics in Metrics.
- Provider and model health tests against the real upstream endpoints.
- Metrics cleaner for requests, failures, and audit history.
- Real authentication with `scrypt` password hashing, HttpOnly session cookies, and `admin`, `operator`, and `viewer` roles.
- Server-generated gateway keys (`sk-gw-…`) with optional combo restrictions and expiry.
- SQLite persistence in WAL mode. Provider keys stay on the server.

## Requirements

- Very little memory: in production the server measured **about 100 MB of RAM** in normal use and **about 130 MB under heavy load** (202 requests in 40 minutes through one combo), so a small VPS is enough.
- Node.js **22 or newer** (required for `node:sqlite`), or Bun.
- npm or Bun for installing dependencies.
- Your own API keys for the providers you want to enable.

## Install on Windows (one command)

On a Windows PC or Windows VPS, open **PowerShell** and paste one line — the installer checks/installs Node.js 22+ (via winget), downloads the current version from GitHub, builds, starts the server, and opens the panel in your browser:

```powershell
irm https://raw.githubusercontent.com/edizioandroid/omnigetel-router/main/install.ps1 | iex
```

It installs to `%USERPROFILE%\OmniGetelRouter` without administrator rights, creates a desktop shortcut, and the panel opens at `http://127.0.0.1:3000` (first login `admin` / `admin123` — change the password right away). Running the installer again later updates the code while **preserving your `data` folder (database, keys, settings) and your `.env`**. Prefer a file? Download `install.ps1` from this repository and run `powershell -ExecutionPolicy Bypass -File .\install.ps1` (options: `-Port 8080`, `-InstallDir D:\OmniGetel`).

The panel binds to `127.0.0.1` only. On a VPS, do not expose that port directly: put it behind an HTTPS reverse proxy and set `PUBLIC_ORIGIN=https://your-domain` plus `COOKIE_SECURE=1` in `.env`.

## Quick start (manual, any OS)

```bash
npm install
cp .env.example .env
npm run build
npm start
```

Then open:

```text
http://127.0.0.1:3000
```

Default first-login credentials:

```text
Username: admin
Password: admin123
```

Change the administrator password immediately after the first login in **Settings → Account credentials**. For a public deployment, set a strong `ADMIN_PASSWORD` in `.env` before the first boot and put the panel behind HTTPS.

## First setup

1. Sign in as the administrator.
2. Open **Providers**.
3. Open a fixed provider and add your own API key.
4. Use **Test** to check the provider connection.
5. Hide any provider you do not want combos to use.
6. Open **API & Integration** and create a gateway key.
7. Point your client to the OmniGetel base URL and choose a combo such as `getel-auto`, `getel-codigo`, `getel-deepseek`, or `getel-vision`.

Providers without keys do not break fixed combos: their models are skipped until a key is added.

## Client configuration

Use OmniGetel as an OpenAI-compatible provider:

```text
Base URL: http://127.0.0.1:3000/v1
API key:  sk-gw-your-generated-gateway-key
Model:    getel-auto
```

Example:

```bash
curl http://127.0.0.1:3000/v1/chat/completions \
  -H "Authorization: Bearer sk-gw-your-generated-gateway-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "getel-auto",
    "messages": [
      { "role": "user", "content": "Reply with OK" }
    ]
  }'
```

For Anthropic-compatible clients, use the server root as the base URL and a model or combo name supported by `/v1/messages`:

```text
Base URL: http://127.0.0.1:3000
API key:  sk-gw-your-generated-gateway-key
Model:    getel-auto
```

## Development

```bash
npm install
npm run dev
```

The development server prints its local URL. The JSON API is served by the included Vite middleware.

## Production

Build first, then run the standalone Node server:

```bash
npm run build
npm start
```

`npm run preview` is an alias for the same standalone server. Do not use `vite preview` for this project: the production database uses `node:sqlite`, and the standalone server is the supported runtime.

## Configuration

Copy `.env.example` to `.env`. The `.env` file and the SQLite database are ignored by Git.

| Variable            | Default          | Purpose                                                             |
| ------------------- | ---------------- | ------------------------------------------------------------------- |
| `ROUTER_DB_PATH`    | `data/router.db` | SQLite database file, opened in WAL mode                            |
| `ADMIN_USER`        | `admin`          | Bootstrap administrator, created only when the users table is empty |
| `ADMIN_PASSWORD`    | `admin123`       | Bootstrap password; change it before public use                     |
| `SESSION_TTL_HOURS` | `168`            | Login session lifetime                                              |
| `HOST`              | `127.0.0.1`      | Standalone server bind address                                      |
| `PORT`              | `3000`           | Standalone server port                                              |
| `PUBLIC_ORIGIN`     | unset            | Public HTTPS origin when running behind a reverse proxy             |
| `COOKIE_SECURE`     | unset            | Set to `1` when the panel is served over HTTPS                      |

## Data and security notes

- The fixed catalog is stored in `server/catalog-seed.json` and contains no API keys or personal history.
- Runtime data is stored in `data/router.db`; never commit that file.
- Provider API keys are stored server-side in SQLite. Protect the database file and the host account.
- Gateway keys are generated by the server; clients should never receive provider keys.
- Hidden providers and providers without keys are skipped by combos.
- Some upstream providers restrict which clients may call them. OmniGetel forwards the real client User-Agent instead of pretending to be another application.

## Checks

```bash
npx tsc --noEmit
npm test
npm run build
npm run lint
```

## Built with

TanStack Start · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Vite 8 · SQLite (WAL) · Vitest

## License

MIT — see [LICENSE](LICENSE).
