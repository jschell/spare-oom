# Implementation progress

Updated 2026-12-25. Application repository: `jschell/spare-oom`. Requirements copied from wardrobe-wear-and-combinations PRD revision 1.1. This is an early working metadata implementation; no production resources or family deployment exist.

| Phase               | Status      | Implemented                                                                                                                                                                        | Remaining gates                                                                                                        |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 0 Foundation        | In progress | Pinned TS/Vite/Worker toolchain; separate production/local identity; strict shared schemas; atomic CAS/receipt/journal; job outbox/lease prototype; deterministic scoring fixtures | Complete settings/domain registry, signed sync, real image/ZIP measurements, production dispatcher/sweeper/rate limits |
| 1 Catalog/photos    | Partial     | Category/role/name entry, colors/notes, availability/favorites/recurring, archive, search/filter, mobile UI                                                                        | Photo runtime, capture/basic transforms/media isolation and real-device validation                                     |
| 2 Wear/combinations | Partial     | Explicit date/coverage confirmation, single-item/repeat/recurring/multi-select logging, historical archived/unavailable items, history/counts, saved combinations and variations   | Plans/sets, log removal, complete verified data+media backup/restore                                                   |
| 3 Suggestions       | Partial     | Shared pure seeded v1 engine, feature normalization, anchors/constraints and outcomes, core golden fixtures, explicit like/dislike, editable preferences                           | Stable targeted-card replacement, capacities/settings, complete end-to-end golden coverage and pilot                   |
| 4 Reliability/pilot | Not started | Journal foundation only                                                                                                                                                            | Offline, signed reconciliation, conflicts UI, multi-tab purge, recovery and pilot                                      |
| 5 Photo enhancement | Gated       | None; no false processing controls                                                                                                                                                 | Representative real-photo runtime/fidelity validation                                                                  |
| 6 Household sharing | Gated       | None                                                                                                                                                                               | Explicit grants/loans/revocation                                                                                       |

## Verification so far

- `npm run typecheck` passed (browser and Worker separate TS environments).
- `npm test`: 17 tests passed across recommendation golden scenarios, production auth and real local D1 integration.
- `npm run build` passed; initial browser JS 33.92 KiB gzip, CSS 2.51 KiB gzip.
- `npm run db:local` applied migration 0001 to local D1 successfully.
- `npm run worker:check` passed; production bundle dry run only, no deployment.
- Mobile browser workflow tests in progress; no real-iPhone evidence.

## Contracts and limitations

See ADR 0001 for the typed-document storage decision and full-record mutation semantics. Private offline persistence defaults off and cannot yet be enabled. Photos, exports/imports and sharing are unavailable. Permanent item deletion is unavailable; archive preserves history. No production scheduler or rate limiter is active. Current receipts/journal are retained without pruning pending maintenance implementation.

## Next three tasks

1. Finish browser workflow checks and remaining core UI defects; implement signed fixed-boundary sync with reconciliation tests before any private offline caching.
2. Complete durable transfer/restore infrastructure with bounded runtime evidence and staged atomic activation; verify an empty-account round trip.
3. Implement and measure trusted server image normalization plus browser capture/basic transforms; keep uploads disabled until real-iPhone validation passes.

## Environment

Local migration only; no production migrations. Required configuration names: `DB`, `ASSETS`, `APP_ORIGIN`, `ACCESS_ISSUER`, `ACCESS_AUDIENCE`, `ALLOWED_SUBJECTS`. No secret values or real identity IDs are stored here. Local fixture entry is never imported by production. See manual tests for validation that requires physical devices or elapsed pilot time.
