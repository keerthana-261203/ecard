# ECard

ECard is a digital business card and professional directory application. Users can create and publish cards, browse public profiles, save connections, send inquiries, and share public card URLs and QR codes.

## Technology

- React 18 and Vite 6
- Node.js and Express 4
- PostgreSQL with Prisma 7
- Cloudinary for card profile image uploads (optional service configuration)
- Resend for password reset email (optional service configuration)

## Requirements

- Node.js `^20.19`, `^22.12`, or `>=24` (the Prisma version in the lockfile requires one of these ranges)
- npm 9 or later (the lockfile is version 3; this project uses npm workspaces)
- PostgreSQL
- Cloudinary account credentials only if image uploads are needed
- Resend account, API key, and verified sender only if password reset email is needed

The repository does not declare a PostgreSQL server version. Use a supported PostgreSQL release compatible with the installed Prisma PostgreSQL adapter.

## Project layout

```text
frontend/                 React/Vite application, UI, styles, and frontend tests
backend/src/               Express API, authentication, routes, and integrations
backend/prisma/schema.prisma
backend/prisma/migrations/ PostgreSQL migration history (keep these files in Git)
api/index.js               Serverless API entry point
vercel.json                Deployment routing/build configuration
package.json               npm workspace scripts
package-lock.json          Locked dependency versions for all workspaces
.env.example               Safe configuration template; contains no credentials
```

The frontend calls the relative `/api` path. In local development Vite proxies it to `http://localhost:4000`; deployments route `/api` through the configured API entry point. There are no `VITE_*` secrets or frontend API URL variables.

## PostgreSQL and environment setup

Cloning this repository does **not** copy another developer's PostgreSQL database, card records, or environment secrets. Each developer needs their own PostgreSQL database and local environment file.

1. Install and start PostgreSQL using your operating system's installer or package manager.
2. Create a database named `ecard`, for example from `psql`:

   ```sql
   CREATE DATABASE ecard;
   ```

3. From the repository root, copy the safe example file:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Edit the root `.env` and set `DATABASE_URL` to your local PostgreSQL URL. URL-encode reserved characters in the username or password. Set `JWT_SECRET` to a unique random value of at least 32 characters. Never commit `.env`.

   ```dotenv
   DATABASE_URL=postgresql://postgres:<URL_ENCODED_PASSWORD>@localhost:5432/ecard?schema=public
   JWT_SECRET=<unique-random-value-at-least-32-characters>
   ```

5. Install the locked dependencies from the repository root:

   ```powershell
   npm.cmd ci
   ```

   On macOS/Linux, use `npm ci`.

6. Validate/generate the Prisma client and apply the existing migrations:

   ```powershell
   npm.cmd exec --workspace backend -- prisma validate
   npm.cmd exec --workspace backend -- prisma generate
   npm.cmd exec --workspace backend -- prisma migrate deploy
   ```

   `DIRECT_URL` is optional. Set it only when Prisma migrations need a direct PostgreSQL connection while `DATABASE_URL` uses a pooled connection. Do not use `prisma migrate reset` on a database containing data. `migrate deploy` applies pending checked-in migrations and does not reset the database.

## Environment variables

There is one environment file for local development: the **repository-root `.env`**. The backend explicitly loads it. The frontend does not load credentials and requires no separate frontend `.env` file.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection for the API and Prisma |
| `JWT_SECRET` | Yes for authentication | Private signing key, at least 32 characters; use a unique value per deployment |
| `NODE_ENV` | Optional | Set to `development` locally or `production` in deployment |
| `PORT` | Optional | Express port; defaults to `4000` |
| `FRONTEND_URL` | Optional locally; set for deployment | Allowed frontend origin and password-reset link origin; defaults to `http://localhost:5173` |
| `COOKIE_NAME` | Optional | Session cookie name; defaults to `ecard_token` |
| `COOKIE_SAME_SITE` | Optional | Cookie SameSite policy; defaults to `lax`. Cross-site `none` cookies require HTTPS |
| `DIRECT_URL` | Optional | Direct PostgreSQL connection for migrations when runtime URL is pooled |
| `CLOUDINARY_CLOUD_NAME` | Optional | Cloudinary account cloud name |
| `CLOUDINARY_API_KEY` | Optional | Cloudinary server-side API key |
| `CLOUDINARY_API_SECRET` | Optional | Cloudinary server-side API secret |
| `RESEND_API_KEY` | Optional | Resend API key for password-reset email |
| `EMAIL_FROM` | Optional with Resend | Sender address verified in Resend, e.g. `ECard <hello@your-domain.example>` |

The three Cloudinary variables are required together for image uploads. The Resend key and verified sender are required together for password reset email. Optional service credentials can remain blank if those integrations are not being used.

## Cloudinary image uploads

The existing editor uploads the card's profile image to the authenticated `POST /api/cards/:id/image` endpoint. The server accepts JPEG, PNG, and WebP images up to 5 MB, streams them to the `ecard/profiles` Cloudinary folder, and stores the secure image URL and Cloudinary public ID in the card's PostgreSQL record. Reopening a card reads that saved image; the public card serializer exposes its URL, not its deletion identifier. Image removal calls `DELETE /api/cards/:id/image` and removes the associated Cloudinary asset.

Create a Cloudinary account and copy the cloud name, API key, and API secret from its dashboard into the root `.env`. These credentials are server-only and must never use a `VITE_` prefix. If any credential is missing, the upload endpoint returns a configuration error. Invalid credentials or a Cloudinary request failure are returned through the API error handler; verify the Cloudinary dashboard and server logs when troubleshooting.

This repository's code path and persistence are integrated, but a real remote upload has not been performed as part of this setup audit. To verify a deployment, configure credentials and upload a test image from a test card, then reopen that card and confirm the image loads.

## Resend email

Resend is used for **password reset email only**. The backend requires `RESEND_API_KEY` and `EMAIL_FROM`; the sender/domain must be verified in Resend. Inquiry delivery is handled by the in-app, owner-only inquiry inbox. There is no Resend inquiry notification in the current implementation.

## Run locally

From the repository root, after configuring PostgreSQL and `.env`:

```powershell
npm.cmd run dev
```

Open `http://localhost:5173`. Vite serves the frontend and proxies API requests to Express on port `4000` by default. The backend checks `DATABASE_URL` and a 32-character `JWT_SECRET` at startup in development.

## Tests and production build

Run from the repository root:

```powershell
npm.cmd test --workspace frontend
npm.cmd test --workspace backend
npm.cmd run build
```

The backend's PostgreSQL integration test runs when `DATABASE_URL` is configured. It creates temporary test accounts and removes those test-owned records in cleanup; it does not reset the database. Frontend tests use Node's test runner. The production frontend output is written to `frontend/dist/`.

## Git and security notes

- `.gitignore` excludes `.env`, `.env.*` except `.env.example`, dependency folders, build output, logs, temporary files, and local upload folders. Prisma migrations, source, and package lockfiles remain trackable.
- Review `git status` and `git diff --cached` before committing. If a secret was ever committed, removing it from the latest commit is not enough; rotate it with its provider.
- Keep `JWT_SECRET`, database passwords, Cloudinary secrets, and Resend API keys on the backend only. Do not put them in frontend source, `VITE_*` variables, screenshots, or issue reports.
- Use HTTPS in deployment. Configure `FRONTEND_URL` to the actual frontend origin and use an appropriate cookie policy for the deployment topology.
- Never use `prisma migrate reset` against a database you want to preserve.

## Current setup notes

The checked-in migration history contains six PostgreSQL migrations. On the configured development database, Prisma reports the schema is up to date. A separate empty database was not created for this audit; the repository's existing database and user data were left intact.

The dependency audit on 2026-12-03 reported six remaining advisories (five high, one moderate, no critical) after the compatible `cross-spawn` lockfile update and Prisma patch update. Remaining findings affect Prisma 7 transitive dependencies, React Router 6, and Zod 3. npm currently offers major-version changes for React Router and Zod, and a Prisma downgrade for some advisories; those breaking changes were not forced into this setup pass. Re-run `npm audit` before deployment and review the advisories before selecting compatible upgrades.
