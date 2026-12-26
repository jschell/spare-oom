# ADR 0004: free-first operating goal

Date: 2026-12-25. Status: accepted product goal; architecture changes and cost validation are planned, not implemented by this documentation change. Supersedes earlier assumptions that the app should start on Workers Paid or that a free Images allowance selects the normalizer.

## Goal and preserved requirements

Target $0 recurring infrastructure charges under measured normal six-person household usage, with explicit resource budgets, useful quota-exhaustion behavior and an optional low-cost fallback. Preserve private accounts, trusted upload normalization, source fidelity, atomic/idempotent writes, sync correctness and verified data-plus-photo recovery. A zero bill is not an unconditional availability promise. Existing-domain and existing-account costs, new cash spending, electricity, maintenance and development effort must be reported separately.

Do not purchase a plan, enable a paid processor or provision another service automatically when a quota is reached. Record the measured limitation, available options and an explicitly selected deployment profile. If Workers Paid already exists on the account, determine the app's incremental usage before spending effort eliminating its shared $5 minimum.

## Target allocation

| Work                                                    | Target location                                                  | Constraints                                                                                                                                  |
| ------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Public app code, icons, schemas, generic reference data | Direct Cloudflare Static Assets by default                       | No personal records or secrets in bundles; migrate security headers before bypassing the Worker                                              |
| Suggestions and recorded-wear counts                    | Browser memory using the shared pure TypeScript engine           | Complete owned metadata, bounded work, stable cards, last-sync/completeness disclosure; real iPhone testing required                         |
| Identity and private record mutations                   | Cloudflare Access + small Worker handlers + D1                   | Identity and ownership remain server-controlled; retain date/revision/reference checks, receipt-first replay and the atomic journal boundary |
| Ordinary saved-state refresh                            | Apply the committed response locally, followed by journal deltas | Preserve immutable dispatched requests; client reconciliation and conflicts need independent implementation evidence                         |
| Sources and fixed thumbnails                            | Private R2                                                       | Authorization on every read, bounded source/derivative accounting, backup and staging included                                               |
| Basic photo edits                                       | Native browser APIs where suitable                               | Client preprocessing cannot replace trusted server validation/normalization                                                                  |
| Mandatory photo normalization                           | Backend selected after feasibility tests                         | Images binding, private service and optional home-lab adapter remain candidates; none is assumed compliant because it is cheap               |
| Maintenance jobs and transfer                           | Durable D1 job state, bounded handlers and dispatch outbox       | Queues are transport, not the durable job ledger; outages and message expiry must recover from D1                                            |

Browser computation can begin with already loaded in-memory records. IndexedDB, offline mutations, multi-tab cache ownership and persistent logout coordination remain separate phase-4 work; full offline support is not a prerequisite for this first saving.

## Constraints established by the critique

1. Workers Free allows 10 ms CPU per HTTP request. Moving the engine does not establish that JWT verification, schema validation, hashing, JSON serialization or sync fit. Measure live Cloudflare CPU rather than substituting Node wall-clock timings.
2. Asset-first routing bypasses the code currently adding CSP, nosniff and referrer headers in `src/server/index.ts`. Add appropriate static `_headers`/platform configuration and retain private API/media response headers. Keep alternate hostnames disabled or equivalently protected. Test the SPA fallback and Access policy coverage.
3. The Images binding does not expose `metadata=none`. Default output can preserve copyright/C2PA, and unchanged-source output can retain embedded metadata. It is not yet a demonstrated substitute for the PRD's trusted metadata-stripping normalizer. Do not expose a private source URL or return an unnormalized original as a shortcut. ADR 0003 remains a local sharp feasibility result, not a deployed service.
4. Images Free includes 5,000 unique transformations per month. At an illustrative three variants per source photo, 6,000 source photos require 18,000 transformations. At published paid transformation rates this is about $6.50 above the allowance, or roughly four billing months if strictly free. Two views per item doubles intake to 36,000 transformations, about $15.50 or eight billing months. Other projects, retries with different settings and enhanced candidates require separate accounting. These are pricing scenarios, not validation of the processing backend.
5. Free D1 has a 500 MB per-database limit and seven-day Time Travel; 5 GB is the account-wide storage allowance. Receipts/journal entries currently have no pruning. Implement retention only after the required replay/sync safety windows and preserve deletion-ledger recovery semantics. Point-in-time database recovery does not replace a verified owned-photo backup.
6. R2's allowance is account-wide. Count owned sources, approved/replaced variants, temporary staging and backups. Existing per-user quotas are logical maxima, not reserved capacity or proof of a free household footprint. A free-only deployment may set lower permitted quotas and a deployment-wide admission budget. Do not reduce image fidelity or recovery solely to save small storage overages.
7. A home-lab processor avoids a rental bill but adds electricity, credentials and availability work. Keep it optional and asynchronous. Prefer outbound job pulling with narrowly scoped source access and server-controlled publication; core logging/browsing must remain independent of its availability. Recover expired dispatches from durable job state.

## Measurement and release gates

- Inventory existing account subscriptions, other projects' allowance usage, domain ownership and processing location. Do not invent account values.
- On the actual target Worker, measure CPU by route: cold/warm authentication, lists, create/edit/log, conflict/replay errors, signed sync pages, maximum allowed payloads, and transfer/media orchestration as implemented. Record sample sizes, tails, failures and account plan. Proposed headroom target: p99 below 8 ms and tested valid maximum operations below the published 10 ms Free limit. This is an engineering target, not a provider guarantee. Do not depend on occasional over-limit grace.
- On the real iPhone SE, test Safari and installed PWA: suggestions, responsiveness, suspension, memory observations, account switching and interrupted work. Use a dedicated Web Worker if computation blocks interactions. Preserve the same scoring fixtures and eligibility rules.
- Verify a complete owned snapshot before marking suggestions complete; apply client record/cursor changes atomically when persistent sync is introduced. Expired cursors request reconciliation without discarding pending work.
- Test normalization on representative real photos and independent metadata inspection: EXIF/GPS, XMP, IPTC, C2PA, orientation, animation, alpha, corrupt/large inputs, unchanged-source behavior and source/detail fidelity.
- Test concurrent quota reservation, cancellation, retries and month boundaries. Photo allowance exhaustion stops or defers new photo processing; it must not prevent text-only item entry or ordinary wear logging. Deferred work lives in durable job state, not a long-lived queue message. Worker/database exhaustion is an availability limit and must be disclosed honestly.
- Restore records and all owned source/approved media into an empty account, including deletion-ledger filtering, before online-alpha readiness.

## Incremental implementation order

1. Verify actual billing/allowances; establish bounded measurement fixtures and record the operating profile.
2. Move suggestions/counts to the browser and replace full post-save reloads with committed-record updates. Keep server validation intact.
3. Introduce asset-first routing with headers and private-route tests.
4. Complete journal-delta client integration, with reconciliation and conflict tests; add persistent offline storage only under its existing gates.
5. Measure real Free-plan CPU/database growth and decide whether the free profile is supportable. Keep the same application contracts if the owner elects the paid profile.
6. Select the trusted photo backend through a bounded feasibility iteration; add quotas, durable execution and verified transfer/recovery. Existing independent product work is tracked in the progress document.

Spend a focused implementation iteration on free-tier feasibility, then document the decision. Do not introduce a mandatory new server, custom identity system or major distributed-storage redesign solely to avoid $60/year. A separate GitHub repository is evaluated in [the storage assessment](../GITHUB_STORAGE_ASSESSMENT.md); D1/R2 remain authoritative for private application data.

## Sources checked 2026-12-25

- Workers CPU/plan limits: https://developers.cloudflare.com/workers/platform/limits/
- Workers account pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Static Assets billing and headers: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ and https://developers.cloudflare.com/workers/static-assets/headers/
- Images metadata behavior and pricing: https://developers.cloudflare.com/images/optimization/features/#metadata and https://developers.cloudflare.com/images/pricing/
- D1 limits and pricing: https://developers.cloudflare.com/d1/platform/limits/ and https://developers.cloudflare.com/d1/platform/pricing/
- Queues pricing/retention: https://developers.cloudflare.com/queues/platform/pricing/
- R2 pricing: https://developers.cloudflare.com/r2/pricing/

Provider facts above are checked documentation. Cost scenarios, headroom goals and migration order are our proposed decisions. No deployed free-tier result has been demonstrated.
