# OmniGetel Router — project rules

- The bundled catalog in `server/catalog-seed.json` is fixed: 46 providers, 170 models and 23 combos. It must never contain API keys, gateway keys, users, logs, audit history or personal data.
- Fixed providers, models and combos cannot be deleted or rewritten through the UI or state API. `enforceFixedCatalog` in `server/db.mjs` is the server-side guarantee.
- For a fixed provider, users may add their own API keys and hide/show the provider. Hidden providers and providers without an API key are skipped by combos.
- Users may add custom providers, custom models and custom combos, and may duplicate a fixed combo to edit the copy.
- All application state is persisted server-side in SQLite (`data/router.db`, WAL) via `PUT /api/state`. Never store app/auth state in `localStorage`; only theme (`omnigetel_theme_v2`) and language (`omnigetel_lang`) preferences are browser-side.
- Authentication is real: `scrypt` + salt in `users`, HttpOnly `og_session` cookies, and server-enforced `admin | operator | viewer` roles with `all | combos` access modes. Bootstrap login is `admin` / `admin123` unless `ADMIN_USER` / `ADMIN_PASSWORD` are set before first boot.
- Server code lives in `server/`: `db.mjs` (SQLite, crypto, sessions, fixed catalog), `api.mjs` (`/api/*` and `/v1/*`), `vite-plugin.mjs` (dev middleware) and `standalone.mjs` (production Node server).
- Provider API keys are server-side only. Never trust client-supplied users, secrets or identity; `sanitizeState` and `viewState` enforce isolation and blank provider keys for non-admins.
- Gateway keys are issued only by `POST /api/keys`, and `/v1/*` requests are authenticated and logged.
- Combo routing is sequential fallback, never a simultaneous race. Keep providers interleaved inside combos where possible.
- UI text uses inline `t(en, pt)` from `src/lib/i18n.tsx`. English is the default language; Portuguese (Brazil) is the second supported language. Preserve the existing design system.
- Run locally with `npm run dev`; for the built app use `npm run build && npm start`. Plain Node 22+ is required for `node:sqlite`; `vite preview` is not the supported production runtime.
