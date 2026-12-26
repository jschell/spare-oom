# Deployment and operations

No Cloudflare account resources have been created and no domain has been selected. Local development needs neither credentials nor external providers.

1. Provision separate staging and production D1 databases. Replace the explicit database ID placeholder in a private deployment copy of `wrangler.jsonc`; never invent an ID or deploy `wrangler.local.jsonc`.
2. Set `SYNC_SECRET` as a deployment secret with at least 32 random bytes, and keep it stable across deploys to preserve cursor validity. Configure `APP_ORIGIN` to the exact HTTPS origin; configure `ACCESS_ISSUER` (`https://TEAM.cloudflareaccess.com`, no trailing slash), application `ACCESS_AUDIENCE` and `ALLOWED_SUBJECTS` as a JSON array of verified immutable subject IDs. Empty/missing values fail closed.
3. Configure the Access application, family identity policy and custom Worker domain. Keep `workers_dev` and preview URLs disabled. `run_worker_first` authenticates assets as well as API routes. Verify all custom and alternate hostnames before enabling family access.
4. Run `npm ci`, `npm run check`, `npm run test:browser`, `npm run worker:check`; apply migrations to staging explicitly before production. Local command `npm run db:local` never applies remote migrations.
5. Deploy the production entry with a reviewed deployment configuration. Check missing/invalid/expired/wrong-audience tokens and valid-but-not-allowlisted subjects; then test both real accounts for every private resource and count.
6. Verify the built-in 120 fresh saves/account/minute limit and add edge-level limits appropriate to the deployment before broad use. Restore, delete-account and photo paths remain unavailable. Do not call the current build an alpha or invite valuable irreplaceable data before backup/restore and media gates pass.

## Data and privacy

Production database content is private; the source repository is public. Never commit real item photos, account subjects, tokens, catalog records, exports or database copies. Application logs record request ID and generic error code only. There is no analytics or external photo provider. API responses use `private, no-store`; the browser currently retains private data in memory only. There is no service worker yet and no promise of offline startup. Sign-out clears in-memory records and dialogs and redirects to Access logout.

## Recovery and upgrades

Migrations are append-only once merged. Back up the database before each real schema change and validate recovery in isolated staging. No app backup/restore or deletion-ledger pipeline exists yet. Production data recovery has not been demonstrated. The requirements' RPO/RTO are targets, not measured commitments. Keep accounts small and disposable during development.

## Resume work

Read PRD, progress and ADRs. Run local checks first, then implement the next listed tasks. Keep completed code and verification distinct from device/runtime gates. Do not introduce a production fixture bypass or silently enable optional processing. Use the existing receipt/journal boundary for every new mutation.
