# ADR 0001: early private metadata foundation

Date: 2026-12-25. Status: implemented, phase-0 exit still pending.

## Decisions

Use TypeScript/vanilla DOM and Vite, D1, and Cloudflare Access via pinned `jose`. Identity is verified issuer + immutable subject. Subject allowlist is deployment configuration, never submitted identity. The local fixture entry is a separate file with a loopback-host guard and is not bundled into production.

Use one typed document table (`entities`) for the first metadata slice rather than a partly implemented set of relational tables. Owner, kind, ID, revision, sequence and tombstone are database columns. JSON payloads pass strict shared schemas. Kind + account + entity ID is the key. Historical/date uniqueness is enforced by using date as the daily-log ID. All private queries include owner predicates. A SQLite trigger validates referenced owned items inside the mutation transaction, allowing archived/unavailable historical wear but excluding deleted/foreign records. Category attributes preserve unknown extension values under a versioned object.

A receipt insert is the single atomic mutation boundary. Its trigger checks current revision/import lock, validates references, advances the account sequence, changes the entity and inserts the journal event. RAISE(ABORT) rolls everything back, including the receipt. The repository checks receipts before revision lookup and handles racing identical requests by reading the committed receipt. Receipts currently do not expire: retention is conservative until the scheduled maintenance path is implemented. Signed account-bound inventory and fixed-upper-bound journal pagination are implemented; current-revision hydration is explicit and changes during inventory are replayed before completion. Cursors expire after 30 days and request a nondestructive reconciliation reset. Browser persistence, overlays, conflicts and logout coordination are not implemented.

Full-record PUT/PATCH is explicit in this version: clients send the entire typed document, with `mutationId`, `baseRevision`, `data`. No partial JSON patch semantics. Create uses revision zero and a client UUID in the URL. Empty partial logs are drafts and cannot be saved. Empty complete logs explicitly record nothing tracked. Item deletion is archive-only; permanent deletion and account deletion need durable redaction/cleanup before exposure.

The job prototype commits an outbox entry in an INSERT trigger, uses lease tokens for CAS claim/finalization, and rejects canceled or expired leases. No production job handlers, dispatcher, sweeper or queue resources exist yet. An outbox row alone is not completed dispatch infrastructure.

## Measured evidence

Local Miniflare/workerd D1 integration verifies ownership, concurrent CAS rollback, receipt replay after newer edits, same-date historical logging, reference checks and lease recovery. SQL is also applied with Wrangler migrations locally. See progress for current command results and counts.

## Remaining gates

- Split/index typed domain projections if actual queries warrant them; implement tombstone recreation rules before daily-log removal.
- Complete registry: user-configurable capacities, category-specific attributes, exclusions, sets, plans, personal coloring fields and remaining lifecycle contracts.
- Retention maintenance, multi-tab purge and outbox overlays.
- Real trusted server image normalization and 10 representative real-iPhone inputs; uploads disabled meanwhile.
- Bounded transfer runtime and complete data/media restore, production queue execution and recovery drill.
- Production access configuration/routing, rate limits, manual accessibility and device checks.

These choices intentionally leave milestone rows partial. A working screen is not evidence that its entire phase has passed.

## Session-bound requests

The first-party client sends `X-Account-Id` after authenticated profile bootstrap. This is a stale-session guard, never identity or authorization; all ownership still derives from verified issuer/subject. A mismatch rejects a private read/write before repository access with ACCOUNT_CHANGED. GET /me remains available to discover the authenticated account. The client clears private records, preferences, dialogs and drafts on changed/expired identity and discards older in-flight responses using a local account generation. Focus/visibility rechecks catch session changes in another tab. No private browser persistence exists yet; suspended-tab/offline cache and persistent logout-epoch tests remain phase-4 work.
