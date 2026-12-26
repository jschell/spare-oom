## GitHub Pages local MVP

The local-only app is published at https://jschell.github.io/spare-oom/ by `.github/workflows/pages.yml` on pushes to `main`. The build job runs project checks and the full local browser suite against the real `/spare-oom/` base path before uploading `dist-local/`. The deploy job uses `pages: write` and `id-token: write` with the `github-pages` environment. Pages must have GitHub Actions selected as its source.

Routes use `#/today`, `#/collection`, `#/history` and `#/settings`; no server SPA rewrite is needed. The manifest, app assets, and service worker resolve beneath `/spare-oom/`. The worker handles only that path and cleans up only its own caches. Public deployment includes app code only, never wardrobe records or photos. Browser data is tied to `https://jschell.github.io`; other applications on that origin share the browser security boundary. Use only trusted apps there. Moving to another origin requires backup/export transfer.

Pages ignores `_headers`. The local HTML therefore also provides a CSP and no-referrer policy via meta tags. HTTP-only protections such as `frame-ancestors` require a host supporting response headers if later required. To reproduce the Pages build and offline/recovery checks, run `npm run test:pages`.

## Other local-only MVP deployment

Build with `npm run build:local` and serve `dist-local/` from HTTPS (prefer a dedicated origin). Local hash routes do not require SPA rewrites. No D1/R2/API/account configuration is needed. Apply generated `_headers` or equivalent host security headers. Keep this origin separate from the authenticated cloud app: its service worker supplies the local app for navigations. Origin changes require explicit backup/export transfer. `npm run preview:local` is for local testing, not a public production server. The Pages workflow above is the selected MVP deployment. See [ADR 0005](adr/0005-local-only-mvp.md).

The following instructions describe the separate cloud build.

# Deployment and operations

No Cloudflare account resources have been created and no domain has been selected. Local development needs neither credentials nor external providers.

1. Provision separate staging and production D1 databases. Replace the explicit database ID placeholder in a private deployment copy of `wrangler.jsonc`; never invent an ID or deploy `wrangler.local.jsonc`.
2. Set `SYNC_SECRET` as a deployment secret with at least 32 random bytes, and keep it stable across deploys to preserve cursor validity. Configure `APP_ORIGIN` to the exact HTTPS origin; configure `ACCESS_ISSUER` (`https://TEAM.cloudflareaccess.com`, no trailing slash), application `ACCESS_AUDIENCE` and `ALLOWED_SUBJECTS` as a JSON array of verified immutable subject IDs. Empty/missing values fail closed.
3. Configure the Access application, family identity policy and custom Worker domain. Keep `workers_dev` and preview URLs disabled. `run_worker_first` authenticates assets as well as API routes. Verify all custom and alternate hostnames before enabling family access.
4. Run `npm ci`, `npm run check`, `npm run test:browser`, `npm run worker:check`; apply migrations to staging explicitly before production. Local command `npm run db:local` never applies remote migrations.
5. Deploy the production entry with a reviewed deployment configuration. Check missing/invalid/expired/wrong-audience tokens and valid-but-not-allowlisted subjects; then test both real accounts for every private resource and count.
6. Verify the built-in 120 fresh saves/account/minute limit and add edge-level limits appropriate to the deployment before broad use. Restore, delete-account and photo paths remain unavailable. Do not call the current build an alpha or invite valuable irreplaceable data before backup/restore and media gates pass.

## Free-first deployment decision

Follow PRD 1.3 and ADR 0004 before selecting a plan. Inventory any existing Workers Paid subscription and other applications' shared allowance use. Measure real target-service CPU for the permitted route/payload range; do not use the Node recommendation benchmark as proof of the Free plan's 10 ms CPU limit. Record the selected profile and quota-exhaustion behavior. No automatic purchase/upgrade or provider enrollment is configured or authorized by this plan.

The current configuration still runs the Worker before assets and adds security headers in code. Asset-first routing is a planned optimization: first add equivalent static/platform headers, retain API/media authorization and private response policy, and verify Access coverage, alternate hosts and SPA fallback. Do not change routing alone and assume existing protections survive.

Photo normalization remains unselected for production. Images binding metadata controls do not establish complete stripping; keep it a candidate until independent output tests pass. Native sharp is still a local feasibility adapter and does not become Worker-compatible merely by selecting Workers Paid. A home-lab processor is optional and must not gate ordinary logging.

GitHub Pages, a reference-data repository and a private Git-backed JSON store are evaluated in GITHUB_STORAGE_ASSESSMENT.md. They are not enabled deployment destinations. Keep personal records and photos out of every public bundle, Pages output and source repository. A split Pages/API deployment requires separate authentication/origin/cookie validation and does not replace the private backend.

## Data and privacy

Production database content is private; the source repository is public. Never commit real item photos, account subjects, tokens, catalog records, exports or database copies. Application logs record request ID and generic error code only. There is no analytics or external photo provider. API responses use `private, no-store`; the browser currently retains private data in memory only. There is no service worker yet and no promise of offline startup. Sign-out clears in-memory records and dialogs and redirects to Access logout.

## Recovery and upgrades

Migrations are append-only once merged. Back up the database before each real schema change and validate recovery in isolated staging. No app backup/restore or deletion-ledger pipeline exists yet. Production data recovery has not been demonstrated. The requirements' RPO/RTO are targets, not measured commitments. Keep accounts small and disposable during development.

## Resume work

Read PRD, progress and ADRs. Run local checks first, then implement the next listed tasks. Keep completed code and verification distinct from device/runtime gates. Do not introduce a production fixture bypass or silently enable optional processing. Use the existing receipt/journal boundary for every new mutation.
