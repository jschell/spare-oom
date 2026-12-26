# Implementation progress

## Local-only MVP update

The requested on-device MVP is implemented as a separate build under [ADR 0005](adr/0005-local-only-mvp.md): IndexedDB records/photos, browser suggestions, offline shell, persistence/usage controls, full JSON backup/validated atomic restore, confirmed erase and concurrent-tab revision/generation protection. No backend/account is needed. The limits are 1,000 items, 12,000 records and 50 MB backups. A GitHub Pages deployment workflow now builds the local MVP at `/spare-oom/`; automatic sync, cloud migration and real-iPhone verification remain unimplemented.

The older phase table and remaining work below describe the cloud implementation. They do not disable the local MVP features. Run `npm run dev:local` for local development and `npm run test:local` for production-build offline/recovery tests.

Local MVP verification passed: eight mobile-viewport Chromium workflows (including offline suggestions, interrupted save/restore rollback and concurrent tabs), the five existing cloud workflows, 33 unit/integration tests, type checks, formatting, both builds and the Worker dry run. Local production JS is about 41.7 KiB gzip. Browser tests use separate artifact directories so the suites can run concurrently. Actual iPhone/Safari behavior and storage-pressure eviction remain unverified.

Pages follow-up adds base-path-aware assets/manifest/service worker, path-scoped cache cleanup, hash navigation, HTML CSP/referrer metadata and the eight-workflow local suite under the Pages base path.

## Photo-assisted palette update

Settings now offers the on-device self-photo flow in ADR 0006: guided manual patch sampling, source-pixel median extraction, optional neutral-reference checks, photographed hue/contrast observations, warm/cool/balanced palette comparison, explicit approval and separate suggestion opt-in. Only approved palette data is stored/exported; the selfie and samples are discarded. Engine v2 adds a bounded near-face palette preference while preserving explicit preferences/exclusions. No automatic undertone or seasonal classifier is claimed. Real-phone/real-lighting validation remains pending. The 42 unit/integration tests and 25 browser workflows (10 each at root/Pages base, five cloud) pass locally; the photo workflow also runs with the browser offline and verifies that backups contain no selfie. See [photo assessment reference review](PHOTO_COLOR_TOOL_REVIEW.md) for the requested subagent research and the distinction from automatic typing.

## Local color studio update

ADR 0007 implements the requested comparable features: real local MediaPipe worker sampling with cancel/manual fallback, editable patches/frame, iris-ring sampling, experimental season neighbors with missing-evidence paths, all twelve original 24-color comparison palettes, two-pane virtual draping, calibration preview, measured-color guide and labeled PNG download. Real model detection and an offline repeat pass on Google's public demonstration fixture. Model/runtime are prepared on demand, hash/version pinned and self-hosted; telemetry is blocked. Only approved colors/season are persisted. All 49 unit/integration tests and 31 browser workflows (13 root local, 13 Pages base, five cloud) pass locally, along with type/format/build checks and the Worker dry run. Real iPhone and assessment-accuracy validation remain outstanding.

## Cloud implementation history

Updated 2026-12-25. Application repository: `jschell/spare-oom`. Foundation implemented from wardrobe-wear-and-combinations PRD revision 1.1; revision 1.2 now accepts the free-first goal, GitHub storage assessment and MVP workflow validation scope. These planning changes do not implement the new architecture. This is an early working metadata implementation; no production resources or family deployment exist.

| Phase               | Status      | Implemented                                                                                                                                                                                                                                                                                | Remaining gates                                                                                                                            |
| ------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 0 Foundation        | In progress | Pinned TS/Vite/Worker toolchain; separate production/local identity; strict shared schemas; atomic CAS/receipt/journal; signed fixed-boundary sync and reconciliation; write-rate limits; job outbox/lease prototype; deterministic scoring fixtures                                       | Complete settings/domain registry, real-iPhone normalization and browser runtime evidence, ZIP measurements, production dispatcher/sweeper |
| 1 Catalog/photos    | Partial     | Category/role/name entry, colors/notes, availability/favorites/recurring, optional tags/material/brand/metal/warmth/storage details, archive, search/filter, mobile UI                                                                                                                     | Photo runtime, capture/basic transforms/media isolation and real-device validation                                                         |
| 2 Wear/combinations | Partial     | Explicit date/coverage confirmation, single-item/repeat/recurring/multi-select logging, historical archived/unavailable items, history/counts, saved combinations and variations                                                                                                           | Plans/sets, log removal, complete verified data+media backup/restore                                                                       |
| 3 Suggestions       | Partial     | Shared pure seeded v1 engine, feature normalization, anchors/constraints and outcomes, core golden fixtures, explicit like/dislike, editable preferences, accessory capacities, personal pair rules, session-local targeted replacement and optional manual coloring notes (ignored by v1) | Complete end-to-end coverage and pilot                                                                                                     |
| 4 Reliability/pilot | Not started | Server journal/sync primitives only                                                                                                                                                                                                                                                        | Offline client reconciliation/overlays, conflicts UI, multi-tab purge, recovery and pilot                                                  |
| 5 Photo enhancement | Gated       | None; no false processing controls                                                                                                                                                                                                                                                         | Representative real-photo runtime/fidelity validation                                                                                      |
| 6 Household sharing | Gated       | None                                                                                                                                                                                                                                                                                       | Explicit grants/loans/revocation                                                                                                           |

## Verification so far

- `npm run typecheck` passed (browser and Worker separate TS environments).
- `npm test`: 33 tests passed across recommendation golden scenarios, production auth, real local D1 integration and normalization.
- `npm run build` passed; current browser JS about 36 KiB gzip, CSS 2.57 KiB gzip.
- `npm run db:local` applied migrations 0001 and 0002 to local D1 successfully.
- `npm run worker:check` passed; production bundle dry run only, no deployment.
- Five mobile-viewport Chromium browser workflows passed (catalog → wear → history → account isolation; failed-save draft retention/safe text rendering; stable targeted suggestion replacement without automatic wear). No real-iPhone evidence.

## Contracts and limitations

See ADR 0001 for the typed-document storage decision and full-record mutation semantics. Private offline persistence defaults off and cannot yet be enabled. Photos, exports/imports and sharing are unavailable. Permanent item deletion is unavailable; archive preserves history. No production scheduler is active. Saves are limited to 120 fresh requests per account per minute; committed receipt replays remain available. Current receipts/journal are retained without pruning pending maintenance implementation.

## Next three tasks

1. Prepare the isolated synthetic workflow demo described in MVP_WORKFLOW_VALIDATION.md; reuse real catalog/logging/engine behavior and label photo/sync/quota simulations. Validate the main phone tasks without requiring a new backend or repository.
2. Execute the first bounded free-first iteration from ADR 0004: inventory the intended account's actual billing/allowances, move suggestions/counts into browser memory and replace full reloads with committed-record updates. Gate asset-first routing on static-header/private-route tests; measure actual Worker CPU and real iPhone responsiveness before selecting Free.
3. Complete bounded transfer/executor/restore work and select the trusted photo backend through representative input tests. Keep uploads gated until normalization/privacy/media-accounting tests pass; finish other product and offline phases without weakening recovery to meet a zero-cost target.

## Accepted planning updates, not yet implemented

| Item                                          | Status     | Evidence / next gate                                                                                                     |
| --------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| Free-first household operating goal           | Accepted   | PRD 1.3 and ADR 0004; $0 remains conditional on real usage/CPU and photo feasibility                                     |
| Browser-primary suggestions/counts            | Planned    | Server routes still generate/aggregate; existing shared engine can be reused                                             |
| Committed-response updates and journal client | Planned    | Current client still reloads full collections after saves; reconcile/conflict work remains                               |
| Asset-first hosting                           | Planned    | Current Worker-first authentication/headers remain; static-header and alternate-host tests required                      |
| Separate GitHub storage/hosting assessment    | Documented | Public reference data is a fit; D1/private R2 remain selected; no new repository, storage migration or Pages publication |
| Workflow/MVP mock                             | Specified  | Existing local Alice/Bob fixture app works; new seeded/demo scenario controls and photo-state mock are not built         |
| Deployed free-tier cost/CPU proof             | Not run    | Account/domain/configuration remain unselected                                                                           |

## Environment

Local migration only; no production migrations. Required configuration names: `DB`, `ASSETS`, `APP_ORIGIN`, `ACCESS_ISSUER`, `ACCESS_AUDIENCE`, `ALLOWED_SUBJECTS`, `SYNC_SECRET`. No secret values or real identity IDs are stored here. Local fixture entry is never imported by production. See manual tests for validation that requires physical devices or elapsed pilot time.

## Checkpoints

- PR #1: initial implementation commit `6cf6612`; follow-up hardens labels and deletion guards, adds signed sync/rate limits, and verifies mobile browser flows. Local and CI evidence are recorded separately.

## Additional completed work

- Catalog/suggestions follow-up: optional detail fields, user capacities and pairing rules, stable targeted cards with session exclusions, and manual private coloring notes that never alter baseline v1.
- Recommendation scale benchmark: 1,000 items/10,000 logs, reduced from 830–980 ms to 30–125 ms in this Node runtime by preparing lookup/reference structures once. Golden formulas remain unchanged; phone measurements remain pending. See ADR 0002 and raw benchmark results.
- Photo feasibility adapter: pinned sharp/libvips, ten synthetic local normalization runs, bounded source/thumbnails, orientation and metadata tests. No image uploads or external calls. See ADR 0003 for measured numbers, licenses and the real-iPhone gate. This is not representative photo-fidelity validation.
- Foundation PR #1 merged after CI passed at `8ce69d4`. Follow-up changes are on `implement/catalog-and-suggestion-refinements`; each completed slice is committed before merge.

- Final recovery checks cover deletion during inventory reconciliation, expired-cursor reset and missing-secret refusal. Settings offers an explicit device-timezone choice; historical dates remain unchanged.

- Account context hardening: first-party private requests bind to the expected account ID; server identity still comes only from verified Access claims. A changed/expired session clears rendered private records and drafts, and old in-flight responses are discarded. Focus/visibility rechecks detect another tab changing identity. Two additional browser tests cover clearing and delayed-response repopulation. Durable offline/multi-tab lifecycle validation is still a later gate.
