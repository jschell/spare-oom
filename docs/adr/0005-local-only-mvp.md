# ADR 0005: Local-only wardrobe MVP

Accepted 2026-12-25 following the request to build on-device storage. This explicitly changes the MVP delivery target from a cloud-backed family alpha to a **single wardrobe on one trusted browser profile**. The cloud implementation remains available as a separate build; D1/R2 remain its intended authority. There is no cloud-to-device migration or automatic synchronization.

## Delivered behavior

- `npm run dev:local` opens the local MVP on port 5174, with no Worker or account required.
- `npm run build:local` produces `dist-local/`; `npm run preview:local` serves the production build on port 4174. Only the production build installs the service worker.
- IndexedDB stores catalog records, local JPEG photos, daily wear, combinations, explicit suggestion feedback and preferences. The existing deterministic engine executes on device. Wear remains an explicit date/coverage confirmation, not a side effect of suggestions.
- Writes use IndexedDB read/write transactions, revision comparison and bounded mutation receipts (100 recent operations). A stale tab cannot overwrite a newer revision. Restore/erase rotate a generation token, invalidating old tabs even when restored revisions coincide. Transaction completion precedes success messages.
- A versioned service worker caches only the public app shell and build assets. It never caches wardrobe API responses or photos. Records and photos are in IndexedDB and available offline independently of HTTP caching.
- Settings expose estimated usage, a persistence request, export, validated replace-only import and confirmed local erase. Imports validate format/version, record schemas/IDs, unique keys, referenced items and photo data URLs before replacing the current wardrobe in one transaction. Failed validation or aborted writes preserve the existing records.
- Complete JSON backups include photos and preferences. Filenames include an ISO 8601 timestamp (colons replaced for filesystem compatibility). Backups are unencrypted private files. Download initiation is not claimed to verify that the user saved the file.

## Photo boundary

JPEG, PNG and WebP inputs are decoded in the browser, resized to at most 1280 pixels on the longest edge without upscaling, and re-encoded to JPEG. Transparent areas become white. Inputs are capped at 12 MB; decoded images over 40 megapixels and encoded results over approximately 2.25 MB are rejected. HEIC is explicitly unsupported in this MVP; export JPEG first. Originals are not retained or sent to a service. This is basic local photo handling, without background removal, cropping or a verified color-fidelity guarantee. It does not substitute for the separate server photo-normalization release gates.

## Limits and privacy

One wardrobe per browser profile, up to 1,000 items, 12,000 total records and a 50 MB complete-backup size. Saves enforce the backup limit so a successful saved wardrobe remains exportable within this MVP. Photos are embedded in item attributes as JPEG data URLs; a larger implementation should split media into Blob records and use bounded reads rather than full snapshots. No large-library performance or real-iPhone persistence claim is made.

This is a trusted-device mode. Anyone with access to the same unlocked browser profile can open the wardrobe. There is no account login, app PIN, at-rest encryption, household separation, automatic remote backup or device sync. Clearing website data, losing the browser profile or device storage eviction can lose data. Requesting persistence and installing the PWA help but do not replace exported backups. Browser storage is origin-bound: moving domains or protocols does not move the wardrobe. Export before moving.

Prefer a **dedicated HTTPS origin** (localhost for development), not the existing authenticated cloud origin. The local service worker owns the origin's navigation fallback. Static files contain no private wardrobe data. The generated `_headers` provides security headers on hosts supporting that convention; configure equivalent headers on other hosts. Local hash navigation does not require an SPA fallback; no database, R2, queue or Cloudflare Access configuration is needed. Follow-up: GitHub Pages is now selected at `https://jschell.github.io/spare-oom/`, using a validated `/spare-oom/` base path and hash routes. Its service worker is scoped to that repository path; other Pages projects share the origin security boundary and must be trusted. See DEPLOYMENT.md for workflow and header details.

## Validation

`npm run test:local` builds the production app and runs mobile-viewport Chromium workflows covering offline reload and editing, no API requests, shell-cache contents, photo persistence, export/erase/restore, malformed import preservation, stale edits and restore invalidation across tabs. Existing Worker/auth/D1/engine tests and cloud browser tests remain required. Real iPhone Home Screen and laptop browser checks remain manual: photo capture/selection, cold offline start, persistence response, download to Files, restore and storage-pressure behavior.
