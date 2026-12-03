# ECard analysis and implementation plan

## Current architecture and migration status
React/Vite frontend; Express API; PostgreSQL through Prisma ORM 7.10.0; Cloudinary for user media; Resend REST API for password-reset email; Vercel static output plus Express function configuration. The MongoDB database contained no real user/card records, so no application data migration was needed. The homepage sample card and template gallery are frontend presentation data; there are no backend seed records required for those UI elements.

The MongoDB/Mongoose-to-PostgreSQL migration is complete and verified for local development. Prisma Client generation and schema validation succeeded. Initial migration `202611260001_initial_postgresql` was applied to the local PostgreSQL 19 database `ecard`, where these five tables were verified: `users`, `cards`, `card_links`, `saved_connections`, and `password_resets`. Mongoose model files and the Mongoose dependency were removed. `MONGODB_URI` was removed from the root `.env`, and application source plus package manifests contain no MongoDB/Mongoose references.

Local verification results: backend tests, including PostgreSQL integration tests, passed 14/14 with no failures or skips; the frontend production build succeeded. These results cover the current local setup only. No production database migration or Vercel deployment has been performed.

## PostgreSQL model and relationship record
- `users`: UUID, normalized unique email, password hash, token version, timestamps.
- `cards`: UUID, user owner foreign key, nullable unique slug, draft/published status, template, profile scalar columns, image URL/public ID, design colors, public flag, timestamps.
- `card_links`: ordered link records per card, cascade deleted with card.
- `saved_connections`: composite user/card key; both foreign keys cascade on deletion.
- `password_resets`: UUID, user foreign key, unique token hash, expiry, creation timestamp. PostgreSQL does not provide MongoDB TTL behavior; expired tokens are filtered and opportunistically cleaned by the reset flow.

API serializers preserve the existing `_id` and nested `profile`, `links`, `image`, and `design` response shape. Frontend API contracts, JWT cookies, Cloudinary, email delivery, and public visibility rules remain application concerns and were retained through the migration.

## Local connection configuration
The project-root `.env` uses `DATABASE_URL`. For the configured local database, its format is `postgresql://postgres:<URL_ENCODED_PASSWORD>@localhost:5432/ecard?schema=public`; the actual password is local-only and is not documented here. `DIRECT_URL` is optional for environments that provide separate pooled runtime and direct migration URLs, but is not required for this local database. `.env.example` contains placeholders only. Never commit database or service credentials.

## Historical installation blocker
Initial npm registry requests from the ORCA execution environment failed with `EACCES`. This was resolved by installing from the user's PowerShell terminal after that terminal successfully reached the official npm registry. Package installation, client generation, validation, migration, and local integration testing are complete; the old blocker is not an outstanding action.

## Remaining roadmap
1. Continue routine local feature development and regression checks against PostgreSQL.
2. Before release, provision and configure a production PostgreSQL database, review production connection/security settings, and plan any needed production data handling.
3. Verify the Vercel deployment configuration and production environment variables, then deploy only when separately authorized.

Production database migration and Vercel deployment remain unperformed and unverified.