# Spare Oom

A private wardrobe for clothing, jewelry and accessories: catalog the things you own, record wear, save combinations and find new pairings. TypeScript, vanilla DOM/CSS, Vite and a Cloudflare Worker with D1. No AI provider is required.

**Local-only MVP available; cloud alpha remains undeployed.** The local build stores records and basic photos on device, works offline after the first production load, and supports complete export/import. See [local MVP decision and limits](docs/adr/0005-local-only-mvp.md).

**Cloud implementation status.** Catalog metadata, daily wear logs, combinations, preferences and the deterministic recommendation engine work locally. Production authentication is implemented but has not been configured or deployed. Photo uploads, private offline storage, backup/restore and sharing remain gated. See [progress](docs/IMPLEMENTATION_PROGRESS.md), [requirements](docs/PRD.md) and [decisions](docs/adr/0001-foundation.md).

## Operating goal and next validation

PRD revision 1.2 targets **$0 recurring infrastructure under normal measured family usage, with explicit limits and an optional low-cost fallback**. Server authorization, source fidelity and backup/restore remain required. This goal is accepted planning; browser-primary computation, asset-first routing and cost-profile validation have not yet been implemented.

Read [ADR 0004](docs/adr/0004-free-first-architecture.md), the [separate GitHub storage assessment](docs/GITHUB_STORAGE_ASSESSMENT.md) and the [workflow/MVP mock scope](docs/MVP_WORKFLOW_VALIDATION.md). GitHub is suitable for source/public reference data. The local-only MVP now selects on-device IndexedDB; D1 and private R2 remain selected for the separate cloud path. No additional repository or Pages site has been created.

## Personal color palette

On the Pages/local build, open **Settings → Assess colors from a self-photo**. Choose a JPEG/PNG/WebP photo, optionally use **Find face and suggest samples**, review/correct skin and eye samples, and add hair manually. Review tentative seasonal neighbors, compare any two season drapes, adjust face framing/colors, and optionally download a labeled comparison. All twelve comparison palettes have 24 colors. A usable neutral-reference correction can be previewed. Approve selected colors and separately enable their use in suggestions if desired. The selfie is never saved or uploaded; backups contain only the approved palette. Season estimates are experimental heuristics, not a validated diagnosis. The optional local model/runtime uses about 18 MB on first preparation and works offline afterward. See [ADR 0007](docs/adr/0007-local-color-studio.md) and [model provenance/notices](docs/THIRD_PARTY_MODELS.md).

## Run the on-device MVP

```sh
npm ci
npm run dev:local
```

Open http://127.0.0.1:5174. No account, API or cloud database is needed. To test offline installation, use the production build:

```sh
npm run build:local
npm run preview:local
```

Open http://127.0.0.1:4174 once online, then reload before testing offline. Settings → Backup & storage provides export, replace-only import, persistence and confirmed erase. Phone and laptop hold separate wardrobes; export/import transfers a complete copy. Keep backups outside browser storage. Deploy `dist-local/` to a dedicated HTTPS origin with SPA fallback, separate from the cloud app; see [ADR 0005](docs/adr/0005-local-only-mvp.md). The Pages deployment workflow publishes this local-only build at https://jschell.github.io/spare-oom/ after validation on `main`. Local navigation uses URL hashes so refreshing a screen works on Pages.

## Run the cloud development build

Node 24 LTS and npm are required. Dependencies are pinned in the lockfile.

```sh
npm ci
npm run db:local
npm run dev:api
```

In another terminal:

```sh
npm run dev
```

Open http://127.0.0.1:5173. The conspicuous local-development banner switches between two isolated synthetic accounts, Alice and Bob. This uses a separate localhost-only Worker entry point; the production Worker never accepts fixture identity headers. Local test data is in `.wrangler/`, which is ignored by Git.

## Verify

```sh
npm run check
npm run worker:check
npm run test:local
npx playwright install --with-deps chromium
npm run test:browser
```

If an appropriate Chromium is already installed, `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:browser` uses it. Mobile viewport tests are not real iPhone Safari/PWA evidence.

## Deployment

See [deployment](docs/DEPLOYMENT.md). No deployment automation publishes this application; CI only verifies builds and tests. Do not deploy the local configuration. Cloudflare Access issuer, audience and subject allowlist plus a provisioned D1 database are required for production. Worker alternate hostnames are disabled and all application assets/API routes are authenticated except the health endpoint.

## Implementation map

- `src/client`: Today, Collection, History, settings, accessible capture-free entry and confirmation dialogs.
- `src/server`: authenticated same-origin API, private repository, receipt/journal transaction and job/outbox primitives.
- `src/shared`: versioned schemas, categories, preferences and timezone-safe date helpers.
- `src/recommendations`: pure v1 scoring and bounded seeded construction, shared by browser/server.
- `migrations`: D1-compatible SQLite migrations.
- `tests`: scoring fixtures, production auth checks, actual local D1 integration and browser workflows.

No private browser data is persisted yet. Sources are entered as text; all collection artwork is generic inline symbol artwork, never a fabricated photograph of an owned item. Missing-day history is unknown, not inferred non-use. Destructive item deletion is unavailable; archiving preserves history.

## Feasibility and scale runners

```sh
npm run benchmark:recommendations
npm run benchmark:photos
# Local files only; reports use numbered inputs and never transmit images:
npm run benchmark:photos -- /private/path/photo.jpg /private/path/another.png
```

The photo runner uses a separate native Node adapter; it is not a browser/Worker dependency and does not enable app photo uploads. The recorded synthetic fixtures do not replace real iPhone, fidelity or production runtime checks. See [normalization evidence](docs/adr/0003-photo-normalization-feasibility.md) and [recommendation decisions](docs/adr/0002-recommendation-refinements.md).
