# Implementation progress

Updated 2026-12-25. Application repository: `jschell/spare-oom`. Requirements copied from wardrobe-wear-and-combinations PRD revision 1.1. This is an early working metadata implementation; no production resources or family deployment exist.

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

1. Complete the bounded ZIP/transfer and durable executor prototypes; prove an empty-account metadata restore before adding media.
2. Implement private normalization-service/media quotas and browser capture/basic transforms; run representative real-iPhone validation before enabling uploads.
3. Finish plans/sets and safe log removal, then offline overlays, conflict resolution and multi-tab logout; preserve staged release gates.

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
