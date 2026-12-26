# ADR 0002: stable suggestion cards and prepared scoring

Date: 2026-12-25. Status: implemented for the unreleased baseline v1.

Each suggestion card has a session ID and its own seed, anchors and request context. Replacing one card preserves the other cards and never saves wear or preference feedback. Explicit session exclusions are supplied to candidate construction and are not stored in account preferences. Targeted earrings/necklace changes preserve the other selected items; user-locked anchors cannot be replaced implicitly. Failed/no-result replacement retains the existing card.

The baseline tie-break now follows the PRD's seeded hash of sorted IDs, using a frozen nonsecurity FNV-1a integer key. Starter candidates without supported features compare at a neutral 0.5, so explicit dislike (approval 0) ranks below an otherwise unsupported starter. This corrects the initial unreleased implementation before any alpha; feature formulas and engine version remain v1. Future behavioral changes require an engine version bump and updated golden fixtures.

Accessory capacities are explicit private settings, with defaults necklace 1, earrings 1 pair, watch 1, bracelets 2, rings 3. Manual wear logs do not enforce suggestion capacities. Pair likes/avoids and hard excluded colors are editable. Optional personal coloring fields are manual, skip/reset capable, and ignored by baseline v1. No image or demographic inference is performed.

## Scale finding and change

A deterministic synthetic collection of 1,000 items and 10,000 daily logs took 980.25 / 969.34 / 829.68 ms in this workspace's Node 24 runtime. Profiling the code path showed per-candidate reconstruction of historical sets and repeated full-log scans.

Prepare the item map, explicit-feedback lookup, deduplicated reference sets and recent 30-day logs once per request. Novelty uses intersection counts against prebuilt sets and short-circuits an exact match. The maximum Jaccard similarity and the coverage/rotation formulas are unchanged. A repeated reference set has no additional weight in a maximum, so deduplication is exact.

The same fixture after the change measured 124.60 / 41.50 / 30.21 ms, with the same search limits and three results. Raw after-results are in `docs/recommendation-benchmark.json`; reproduce with `node scripts/benchmark-recommendations.mjs`. These are runtime-specific synthetic observations, not phone measurements or a latency guarantee. Golden feature tests pass after the indexing change.
