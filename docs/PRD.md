> **Revision 1.5 — local color studio.** [ADR 0007](adr/0007-local-color-studio.md) extends the Pages build with on-device landmark sampling, editable samples/face frame, an experimental nearest-season heuristic with insufficient-input outcomes, twelve original 24-color palettes, side-by-side draping, neutral-reference preview and explicit PNG comparison download. These are tentative styling comparisons, not validated undertone/season predictions. Hair remains manually reviewed; SDK/model assets are self-hosted with telemetry blocked. Only an approved palette/season label is persisted; a user-requested PNG explicitly contains the photo.

> **Revision 1.4 — photo-assisted personal palette.** The local-only/Pages build now provides an explicit on-device self-photo workflow under [ADR 0006](adr/0006-photo-assisted-palette.md). It measures manually selected patches and offers warm/cool/balanced comparison palettes, with user approval and separate opt-in before engine v2 uses the saved colors as a soft preference. It does not automatically diagnose undertone or seasonal type. The selfie and sample measurements are never saved/exported; only approved palette colors are persisted. Cloud photo assessment remains deferred.

> **Revision 1.3 — local-only MVP delivery, 2026-12-25.** The user has selected an on-device MVP. [ADR 0005](adr/0005-local-only-mvp.md) supersedes the cloud-storage, account-login and default-off offline requirements below **for the separate local build only**. Its authority is IndexedDB on one trusted browser profile, with on-device photos and computation, offline app loading, complete manual export/import, persistence/usage controls and confirmed erase. There is no server identity, device sync, automatic backup or household isolation in this mode. The cloud requirements remain future/separate scope. Public static hosting contains app code only; private data stays on device. Local limits: 1,000 items, 12,000 records, 50 MB complete backups. Real-phone acceptance remains pending.

# Wardrobe, Jewelry, and Accessories: Wear Tracking and Combination Suggestions

Version: 1.2 • Date: 2026-12-25 • Status: early metadata implementation exists; free-first architecture changes planned; photo, recovery and deployment gates pending

## 1. Purpose and handoff

Build a private, mobile-first PWA for several family members to catalog clothing, jewelry, and accessories, record actual use, and discover combinations from things they already own. Photo capture and catalog preparation are first-class workflows. Each person has private records and personal suggestions. Initial expected scale is six users, up to 1,000 items and 10,000 daily logs per user, with up to four source views per item. These are logical scale targets, not reserved storage: the account quota in section 5.8 may limit actual media capacity.

This document is the authoritative implementation specification for `jschell/spare-oom`. Revision 1.1 supplied the foundation; revision 1.2 accepts the free-first operating goal and records the GitHub storage assessment. No domain, Cloudflare account, production configuration, paid plan, additional repository, or AI provider is selected or provisioned by this revision. Default choices below allow implementation to start without additional product questions. Deployment credentials and destination must be supplied or discovered when deployment becomes necessary; local development must not depend on them. Do not interpret this document as authorization to publish private data or enable external photo processing.

A new implementer should read this document, current docs/IMPLEMENTATION_PROGRESS.md and applicable repository instructions, then implement the phases in order. Preserve recorded progress rather than resetting it from the historical section-20 starter template. Update progress and decisions with every meaningful milestone. Do not claim a later phase is complete merely because a mock screen exists.

### 1.1 Product decisions

| Decision | Default |
| --- | --- |
| Main purpose | Track recorded wear and suggest combinations from owned items |
| Users | Separate authenticated accounts; private collections from the first release |
| Initial categories | Clothing, jewelry, watches, shoes, bags, belts, scarves, ties, hats, sunglasses |
| Suggestions | Deterministic rules and personal feedback; browser-primary computation planned; AI optional |
| Operating cost | Target $0 recurring infrastructure under measured normal household usage, with explicit limits and an optional low-cost fallback |
| Photography | Guided single-item capture, batch upload, conservative processing, manual corrections |
| Enhanced catalog images | Optional smoothing and reconstruction with explicit preview and approval |
| Offline | Read and queue manual edits/logs after authenticated initialization; no offline account switching |
| Sharing | Later phase, selected items only; household membership alone grants no collection access |
| Commerce | Shopping, valuation, resale, payments, and marketplace integration excluded |
| Other exclusions | Social feed, body measurements from images, virtual fitting, authenticity or gemstone appraisal |

### 1.2 Success criteria

Pilot with at least two accounts for 14 days during reliable-family-release validation, after the online alpha. Targets: median repeat-outfit logging under 10 seconds; median existing-item swap and log under 20 seconds; at least half of suggestion sessions produce a saved, edited, or worn combination; common catalog entry under 60 seconds of active interaction, excluding photography setup and network waiting. Record measurements with a small opt-in local pilot log; no third-party analytics required. Suggestions must reference only accessible, eligible item IDs. Cross-account access tests must show no disclosure. Restore an exported collection into an empty account successfully before calling the online alpha ready; repeat the recovery drill before the pilot is considered complete.

### 1.3 Free-first operating goal and acceptance

The accepted goal is **free under normal measured household usage, with explicit resource limits and an optional low-cost fallback**. A zero bill is not an unconditional service guarantee and must not reduce privacy, source fidelity, atomic writes or recovery. [ADR 0004](adr/0004-free-first-architecture.md) records the two-reviewer critique, current platform constraints, measurement gates and implementation order. This revision changes the plan; the existing code has not yet been migrated to that architecture.

- COST-01: Inventory existing account subscriptions and other projects' allowance usage before selecting a plan. Report incremental cash cost separately from shared subscriptions, domain costs, home-lab electricity, maintenance and implementation effort. No automatic paid-plan upgrade or paid processing is authorized by this goal.
- COST-02: Make the shared pure TypeScript engine and recorded-wear statistics browser-primary over a complete authorized in-memory snapshot. Move heavy browser work to a Web Worker if needed. Persistent private offline storage remains opt-in and phase-gated; it is not a prerequisite for online browser computation.
- COST-03: Keep identity, ownership, relationship/date validation, revisions, idempotency and mutation receipts/journal authoritative on the server. Client-generated suggestions do not grant access or bypass write validation. Manual historical logging continues to allow owned archived/unavailable items under WEAR-08.
- COST-04: Apply successful committed responses locally instead of reloading every collection after each save; subsequently integrate fixed-boundary journal deltas and tested reconciliation. Preserve dispatched request immutability, conflict visibility and account/session clearing.
- COST-05: Prefer direct free Static Assets for non-sensitive app files, with Access policy coverage as appropriate. Before changing routing, move applicable security headers into static/platform configuration, preserve private API/media headers and authorization, and test alternate hostnames and SPA fallbacks. No personal records, photos or secrets may be embedded in static output.
- COST-06: Demonstrate that real routes fit Workers Free CPU/resource limits with margin. Measure authentication, validation, hashing, serialization, list/sync pages, largest allowed payloads, errors and transfer/media orchestration in the target service. Node benchmark wall time is not a Worker CPU measurement. If normal valid work does not fit, record the optional paid fallback instead of weakening validation or silently splitting correctness boundaries.
- COST-07: Select trusted photo normalization only after actual metadata/fidelity tests. The Images binding does not expose `metadata=none`; its free allowance is not evidence of compliance. Keep metadata entry and wear logging independent of unavailable/exhausted photo processing. Never publish or redirect to an unnormalized original as a failure fallback.
- COST-08: Track allowance consumption across the account, including active media, backups, staging and retained variants. Existing section-5.8 per-user quotas are logical maxima, not proof of a free household footprint. A free-only deployment may use lower permitted per-user quotas and a deployment-wide admission budget. Implement receipt/journal retention after their required safety windows; preserve deletion-ledger semantics and verified restore.
- COST-09: Keep a home-lab processor optional and asynchronous, with durable job state and narrowly scoped access. Core browsing/logging must work while it is unavailable. Do not make a new always-on machine or an elaborate distributed-storage design mandatory solely to avoid a small cloud subscription.
- COST-10: Model onboarding bursts separately from ongoing usage and define quota-exhaustion behavior. A free-only profile defers/rejects new processing honestly; a paid import is a separate explicit deployment choice. Required backup/restore, isolation and real-device gates remain unchanged.

The selected private storage authority remains D1 for records and private R2 for media. A separate GitHub repository has now been assessed in [GITHUB_STORAGE_ASSESSMENT.md](GITHUB_STORAGE_ASSESSMENT.md): suitable for public versioned reference data or an optional public shell; private JSON storage is technically possible but not selected for live records; personal photos and private Pages publication are not substitutes for the current private backend.

For workflow validation before those infrastructure decisions, use the isolated synthetic demo scope in [MVP_WORKFLOW_VALIDATION.md](MVP_WORKFLOW_VALIDATION.md). A mock cannot pass CPU, trusted-normalization, offline-persistence or real recovery gates.

## 2. Personas and principal workflows

1. Clothing-focused user: imports everyday clothes, saves familiar outfits, asks for different accessories.
2. Jewelry-focused user: catalogs earrings, necklaces, rings and bracelets, tracks combinations with optional clothing anchors.
3. Low-effort logger: repeats outfits, confirms recurring items and occasionally explores neglected pieces.
4. Family member: uses an independent account on a personal phone; optionally borrows a permitted shared accessory later.

Core path: sign in → choose enabled categories → capture/import 10–30 items → review photos and tags → create or request a combination → edit and record wear → review history → refine suggestions. Do not require a complete wardrobe before use. Offer a synthetic sample collection only in an isolated demo mode, never as real usage data.

## 3. Information architecture and interaction

Bottom navigation: Today, Collection, History. Settings is reachable from the profile control. Saved combinations are a Collection tab and a Today shortcut, not a fourth deep navigation tree. On desktop use a wider layout with the same routes.

| Route | Required contents and behavior |
| --- | --- |
| /today | Date selector, recurring items, repeat-last-log, three suggestions, build manually, pending-sync state |
| /collection | Search, category filters, availability filter, sort, grid/list, Add item, batch import, saved combinations tab |
| /items/:id | Photos with source labels, editable attributes, availability, recorded wears, pairing rules, archive/delete |
| /capture | Camera/file input, instructions, capture review, processing and comparison, item details |
| /combinations/:id | Items, optional occasion/season, edit/swap, save, log wear; missing-item warnings |
| /history | Calendar/list, daily logs, recorded wear counts, least used, coverage disclosure |
| /settings | Account, preferences, category setup, timezone, privacy, processing consent, export/import, clear device data |
| /sharing | Later phase: granted items, borrowing and return state; absent from initial release |

Never require category → item → separate detail confirmation for each garment when logging. Use a multi-select picker with a persistent review bar. Every destructive operation has a clear consequence and an undo or explicit confirmation. Processing errors retain the source and entered metadata. Empty states explain one useful next action. Accessibility: labeled controls, visible keyboard focus, status announcements, no color-only indicators, and preferred 44 CSS pixel touch targets. Respect reduced motion. Target WCAG 2.2 AA; verify core flows manually with a screen reader.

## 4. Catalog requirements

Requirement IDs are stable references for tests and progress.

- CAT-01: Create an item with category and display name; photo and other metadata optional. Save rough photos/tags now and refine later. Source-ready items remain loggable while optional processing runs. Do not block first use on detailed tagging or a polished flat lay.
- CAT-02: Shared fields: ID, owner, name, category/subcategory, description, colors (multiple), pattern, material, brand, season tags, occasion/formality tags, storage label, availability, favorite, sentimental, recurring, acquired date optional, tracked_since date, archive state, and version/timestamps.
- CAT-03: Category-specific validated attributes are JSON under a versioned schema. Preserve unknown attributes from a newer export as uninterpreted extensions; do not silently discard them.
- CAT-04: Search name, description, brand, and tags; filter category, color, availability and favorites. Default sorting is recently added during onboarding and name thereafter; remember personal selection.
- CAT-05: A pair of earrings is one wearable item, with component_count=2 and optional missing-component note. Separately wearable parts of a set are separate items linked by a set record. A set is a convenience grouping, not a wear event.
- CAT-06: Statuses: available, laundry, repair, lent, missing. Archived items remain in history but are excluded from suggestions. Do not automatically make an item dirty merely because it was worn.
- CAT-07: Similar/duplicate warnings never automatically merge items; two visually identical shirts may be distinct physical items.
- CAT-08: Per-user category enablement hides unused types from entry and suggestions without deleting existing data. Support user-defined subcategory labels, not arbitrary new slot semantics in release 1.

| Category | Optional structured attributes |
| --- | --- |
| Clothing | size label, fit note, warmth 1–3, sleeve/length, layering role: base/mid/outer, garment role |
| Jewelry | metal appearance, user-declared metal/material, stone appearance/type as declared, dimensions, ring size, maker, fastening; no inferred authenticity |
| Watches | brand/model, strap material/color, case appearance, service note |
| Bags | dimensions, capacity label, material, strap style |
| Other accessories | size/dimensions, material, pattern and role as appropriate |

Receipts, valuations, exact home storage locations, serials, certificates, prices, and financial fields are out of release 1. A freeform storage label is private and excluded from suggestion context. No photo analysis should infer sensitive personal attributes.

Acceptance: jewelry-only onboarding never requires a top or trousers; a user can catalog a necklace without price or brand; an archived item still appears correctly in an old log; duplicate-looking items retain different IDs.

## 5. Photo capture, cleanup, glare, and clothing smoothing

### 5.1 Principles and image roles

Keep a source asset and separate derived assets. Never overwrite source bytes with processing results. The source is the user-approved, metadata-stripped normalized upload described below, not a promise to preserve the original phone file bit for bit. Tell users to keep phone originals if they need archival originals.

| Image role | Meaning | Allowed use |
| --- | --- | --- |
| Source | Faithful normalized photo; orientation corrected and metadata removed | Comparison and recovery; default truth for item details |
| Catalog | Crop, background cleanup, conservative exposure/color, approved mild smoothing | Default thumbnail if approved |
| Enhanced preview | Reconstructed flat-lay appearance, stronger wrinkle removal or missing-region synthesis | Optional visual organization; always labeled enhanced |
| Detail | Label, clasp, hallmark, pattern or surface close-up | Identity reference; not automatically smoothed |

Fidelity review checks unchanged graphic text/logo, continuous repeating patterns, preserved seams/pleats/texture, unchanged jewelry links/clasps/stone count, no invented engravings, plausible reflections and no erased condition details. Retake and Keep source are valid outcomes.

User approval means choosing a rendered candidate after seeing the source comparison. It does not mean a model has verified fidelity. Every derivative stores source ID, pipeline version, operations, creation time, approval state and optional model/provider version. Product images must show this provenance in the detail viewer. The default pipeline must not generate missing graphics, alter jewelry designs, recolor metal, erase damage, or invent concealed fabric.

### 5.2 Capture methods and guidance

PHOTO-01: Support camera capture through mobile file inputs with an environment-facing camera hint, existing photo selection, and desktop drag/drop. Device behavior varies; always provide a file-picker fallback. A custom live-camera view using getUserMedia is optional later and must handle denied permission, interrupted camera, unsupported browsers and orientation.

PHOTO-02: Offer presets: clothing flat lay, clothing on hanger, clothing worn, jewelry/accessory, detail. Show short preset-specific tips before capture, dismissible and available again.

- Clothing: diffuse daylight or two broad lights; no direct flash; plain contrasting background; entire item visible with margin; flatten by hand before capture; camera approximately parallel to the item. Avoid mixing warm and cool light.
- Jewelry: clean lens, neutral matte background, diffuse side lighting, avoid direct flash, fill frame without digital zoom, and take another angle for reflections. Include a detail image when identification matters. Do not imply a shiny metal surface should look matte.
- Worn clothing: photograph as straight on as practical, avoid hands covering patterns, warn that hidden regions cannot be recovered faithfully. Offer a crop excluding face before any external processing.
- Batch entry: one item per source image by default, up to 20 files per batch. Multi-item detection and splitting is optional later, always reviewed.

PHOTO-03: Capture review supports rotate, crop, retake, add another angle, select primary photo and continue without cleanup. Batch entry uses a persistent review grid with captured/processing/needs-review/ready/failed states, independent retries and category assignment to selected items. Each item has its own source/candidate approval. Applying a preset to several items never bulk-approves generated reconstruction. Warn on likely blur, clipping, cutoff, low contrast and extreme exposure; let the user override. Record manual edits. Quality warnings can be heuristic and need no AI provider.

PHOTO-04: Accept JPEG, PNG and WebP, maximum 15 MiB per source file and 40 megapixels decoded. Attempt HEIC/HEIF only where the client can decode; otherwise explain how to select/convert JPEG and preserve the item draft. Validate server-side content and dimensions; reject SVG and animated images. Compression preview and limits must be visible before upload.

### 5.3 Processing stages

Default outputs: normalized source maximum long edge 2,048 px, preserving aspect ratio without upscaling; catalog maximum 1,600 px; thumbnails 256 and 640 px. Use JPEG or WebP for opaque photos and PNG/WebP for transparent cutouts. Default lossy quality around 0.9, measured for visible detail rather than assumed exact across encoders. Cap each normalized source at 5 MiB and each catalog derivative at 3 MiB. If limits cannot be reached while usable, let the user crop or accept an explicitly reduced image. Strip EXIF, GPS and other metadata by decoding and re-encoding; flatten to sRGB where supported. Server must independently normalize or verify metadata removal before an asset becomes readable; client cleanup alone is not a trust boundary.

| Stage | Required behavior | Fallback |
| --- | --- | --- |
| 1. Normalize | Correct orientation, metadata stripping, dimension/size validation | Keep local draft and explain decoding failure |
| 2. Quality check | Flag likely blur, clipped highlights, shadows, poor framing | User may accept source or retake |
| 3. Crop/segment | Crop review available, default full frame; automatic mask optional | Manual crop or source photo |
| 4. Background | Transparent or neutral consistent background; preserve thin chains/straps | Adjustable mask/manual correction or disable cutout |
| 5. Light/color | Mild exposure and white-balance candidate with source comparison | Original normalized colors |
| 6. Glare | Conservative highlight control and retake guidance; advanced correction opt-in | Alternate-angle photo; retain unresolved glare |
| 7. Clothing smoothing | Optional category-aware mild candidate; stronger flattening is enhanced | Source or simple cutout |
| 8. Review | Compare source/candidate; approve one or retain source | No approval leaves source primary |
| 9. Derive/store | Generate thumbnails, save provenance, mark ready | Retry job without duplicate assets |

Automatic cutout review must include erase and restore-mask brushes with undo, zoom and a keep-original-background action in phase 5; fine chains/highlights must be recoverable from source pixels rather than regenerated. Image edits can be revisited later from item details without changing logged item identity.

Pipeline architecture must allow stage adapters to be replaced independently. A stage may return unsupported or needs-retake instead of producing a misleading result. No unfinished adapter may pretend to process images: hide its control or clearly label it unavailable.

### 5.4 Glare treatment

PHOTO-FRAME-01: Use a consistent preview canvas and margins while preserving aspect ratio and complete object bounds. Do not stretch long chains or imply real-world scale between items. Source/candidate comparison remains available from item details after initial entry.

PHOTO-GLARE-01: Distinguish unwanted reflection/clipped highlights from legitimate metal sparkle and specular texture. Begin with capture advice and a quality warning, not aggressive editing.

PHOTO-GLARE-02: Baseline can compress recoverable highlights and adjust local exposure conservatively. This cannot recover detail absent from clipped pixels. Do not promise glare removal for all jewelry. A heuristic high-luminance/low-channel-detail region may trigger a possible-glare warning; white fabric and pale backgrounds are expected false positives. Allow override and do not assign a calibrated confidence percentage without validation.

PHOTO-GLARE-03: When important regions are clipped, ask for another angle or better lighting. Store alternate views on the same item. Do not automatically fuse viewpoints in release 1: changes in angle can change geometry and reflections. Cross-polarized capture may be documented as an advanced physical technique later; no special equipment is required.

PHOTO-GLARE-04: Any AI inpainting or multi-image reflection reconstruction is enhanced, requires explicit external-processing consent where applicable and review, and must not be used to infer gemstones, hallmarks, metal purity or condition. Jewelry detail photos never receive automatic reconstruction.

Acceptance: a bright silver necklace retains its visible links and shine; a clipped engraving produces a retake/manual-review warning rather than invented letters; the user can keep an unprocessed photo.

### 5.5 Clothing wrinkle smoothing and shape normalization

PHOTO-SMOOTH-01: Separate background removal, perspective adjustment, surface smoothing, and flat-lay reconstruction. Background removal does not flatten worn clothing.

PHOTO-SMOOTH-02: Baseline manual rotate/crop and optional four-corner planar perspective correction apply only when appropriate to a flat object. Do not offer a single planar warp as a faithful conversion of clothing on a body.

PHOTO-SMOOTH-03: Optional mild smoothing may use an edge-preserving filter constrained to a garment mask. Default intensity is zero. Protect strong printed edges and text; preserve seams, knit texture, pleats and intentional distressing. Treat this as a candidate for human review, not guaranteed wrinkle removal. If the implementation cannot adequately protect details, omit this stage and ship source/cutout images instead.

PHOTO-SMOOTH-04: Strong wrinkle removal, reshaping on-body garments into complete flat lays, or filling occluded sleeves requires an enhanced image-editing adapter. Keep text/pattern references visible to the user. Generated portions are not measured evidence of the item's actual appearance. No feature depends on this adapter being configured.

PHOTO-SMOOTH-05: Detail images and jewelry skip smoothing. Offer revert/regenerate without replacing the source. Primary-image selection is per item; making one image primary never approves another derivative automatically.

Acceptance: striped shirts retain stripe layout, logos and lettering remain legible without altered wording, textured garments retain recognizable texture, and seams/damage are not silently erased. Failures require disabling the candidate or selecting source. Curated review examples must include plain cotton, graphic tee, stripes, knitwear, pleated fabric, shiny fabric and distressed clothing.

### 5.6 Processing execution and privacy

The online alpha runs manual capture, metadata stripping, crop, manual exposure/highlight controls and thumbnails. The operation matrix in section 5.7 is authoritative for phase scope. Phase 5 adds validated automatic cutouts, quality-assisted glare handling, experimental mild smoothing, and optional enhanced editing. Provide a real basic processing path from the start, not just a design placeholder.

Use local browser transformations where practical; use a tested server image-normalization adapter for untrusted uploads. Investigate Cloudflare-compatible image tooling during phase 0. If arbitrary decoding/segmentation cannot run within Worker limits, use a small private processing service with a documented API, explicit configuration and local test implementation; do not send user images to an unconfigured third party. Provider-backed transformations are feature-flagged. Select exact model/library only after license, runtime and representative-image checks; record choice in an ADR. Segmentation model support is not proof of good jewelry masks.

Show processing location per operation: 'On this device', 'Private application service', or 'External provider: [configured name]'. Service location is configured and truthful; do not imply all AI is local. External processing is off by default. Consent identifies provider, image purpose, what is transmitted and configured retention behavior. Consent for tagging does not authorize generative reconstruction. Show crop/face-exclusion options first. Send only selected images and relevant task context, never another account's photos or unnecessary history. Store API keys server-side. Provide per-user spend limits and per-user rate limits; default externally processed jobs disabled until configured.

Photo job state machine: queued → running → awaiting_review → approved; alternatives failed, canceled, rejected. Non-photo maintenance jobs use queued → running → succeeded, with failed/canceled alternatives; they never wait for visual approval. Source-ready item remains usable throughout. De-duplicate by owner + source hash + pipeline settings hash; intentional retries have a job ID. Use bounded retries for transient failures (maximum 3 with backoff), no retries for validation/consent errors. Recheck ownership and consent at job start and before persisting output; canceled/deleted sources discard late results. Expiring temporary uploads must be cleaned up. Failed processing never deletes the source.


### 5.7 Operation release matrix and feasibility gate

| Operation | Online alpha, phase 1 | Photo enhancement, phase 5 | Acceptance |
| --- | --- | --- | --- |
| Capture guidance, retake, rotate and crop | Required | Retained | Camera/file fallback and accessible comparison work on real iPhone |
| Server normalization, metadata removal and thumbnails | Required | Retained | Validated bytes, orientation and metadata absence; source preserved |
| Manual exposure/highlight adjustment | Required; default adjustment zero | Retained | Compare and revert; no claim to recover clipped detail |
| Automatic blur/glare/cutoff warnings | Not required; show manual checklist | Optional after representative-image evaluation | Warning is overridable; white fabric and shiny metal tested |
| Automatic object mask/background removal | Not required; manual crop fallback | Required capability attempt; unsupported photos retain source | Thin chains, straps and fabric edges reviewed; no false success |
| Mild wrinkle smoothing | Unavailable | Experimental optional candidate; intensity zero by default | Real-camera prints, seams and textures pass human fidelity review |
| Generated flat lay / strong wrinkle reconstruction | Unavailable | Optional configured enhanced adapter | Explicit consent, source comparison, labeled result, reject/revert |

The broad pipeline in section 5.3 describes eventual operations, not a claim that each ships in the alpha. A missing optional adapter does not block core logging. A missing normalization adapter does block photo upload release.

Phase-0 exit evidence must name the chosen runtime, image library/version/license and actual memory/request limits; process at least ten representative iPhone inputs end-to-end (orientation, JPEG, PNG, supported HEIC or explicit fallback, large dimensions, reflective jewelry, graphic clothing and corrupt input). Record input/output bytes, elapsed time, peak memory where measurable, metadata verification, rejected-input behavior and representative thumbnails. On-device camera validation cannot be replaced by synthetic fixtures. Do not ship uploads until the trusted server normalization path passes. Edge-preserving filtering is not validated wrinkle removal until phase-5 real-photo review demonstrates usefulness.

### 5.8 Media accounting, quotas and background execution

Four photos means four source views (including detail views), each with at most one current approved catalog/enhanced derivative and two current thumbnail sizes. Source thumbnails remain available for comparison; derivative thumbnails replace only derivative thumbnails. At most one unreviewed enhancement candidate per source. Maximum thumbnail bytes: 128 KiB at 256 px and 384 KiB at 640 px; reduce quality or fall back to the source display if a candidate cannot meet its budget.

Default per-account quota: 5 GiB across owned source, approved, retained, staged and pending media. Show usage and warn at 80%; reserve estimated output space before accepting a job/upload and reject with QUOTA_EXCEEDED before exceeding it. Quota is a deployment integer in bytes, minimum 100 MiB, maximum 50 GiB; no user self-increase. Capacity targets depend on actual average image size. Deletion frees quota only after bytes are removed. Restore/import dry run calculates required and reserved space before accepting parts.

Rejected, superseded pending and abandoned upload bytes expire after 7 days; replaced approved derivatives retain a 7-day undo window, then expire. Source removal cascades to derivatives, thumbnails and jobs; a durable cleanup task reconciles storage accounting. Cleanup is idempotent and must not delete a currently referenced approved asset. Maximum queued/running photo jobs per user: 5; maximum concurrently leased photo jobs per user: 1. Maximum one active export or import per user. Return a capacity message rather than silently dropping work.

Use Cloudflare Queues as the production durable dispatch mechanism with a scheduled sweeper for expired leases and orphan cleanup; a local deterministic runner implements the same handler contract in development. Queue payload is only job ID and kind, never image bytes or credentials. Database job creation and an outbox row commit together; a dispatcher publishes unsent rows, so database/queue dual writes cannot lose jobs. Duplicate delivery is expected. Handler claims a compare-and-swap lease with attempt number and owner token; default lease 120 seconds, heartbeat before half its expiry, and external calls bounded to 60 seconds or polled asynchronously. Only the current lease token can finalize output; deterministic output keys prevent duplicate writes. Recheck cancellation, consent and deletion before publication. Maximum three transient attempts with backoff 10/60/300 seconds; permanent failures terminate immediately. Dead-letter failures remain visible to the owner and operator without logging private media.

A scheduled pass resumes unsent dispatch rows and expired leases and performs TTL cleanup. Exports/imports/deletions use resumable chunk handlers under this executor; progress is durable and cancellation cleans staging. Phase 0 must prove dispatch recovery after a crash between database commit and queue publish, duplicate delivery, lease expiry and deletion during processing. Background jobs are never assumed to survive solely because a request used waitUntil.


### 5.9 Browser photo runtime: native APIs, Wasm and WebGPU

Keep the application and orchestration in TypeScript. Use existing browser APIs and mature inference/image libraries before introducing custom Rust/C++ compiled to WebAssembly. Wasm is a candidate execution backend for selected expensive operations, not a requirement to rewrite the app or proof that an operation is faster or more accurate.

| Operation | Preferred starting approach | Selection rule |
| --- | --- | --- |
| Capture, rotate, crop, resize and thumbnail display | Native browser image/Canvas APIs | Keep unless measured quality/performance requires another implementation |
| Background-removal inference | Existing ONNX-compatible segmentation model via ONNX Runtime Web, directly or through Transformers.js | Benchmark Wasm CPU against WebGPU for the same supported model/input configuration |
| Blur/glare heuristics and heavier pixel filters | Browser/TypeScript baseline; optional existing Wasm library | Adopt Wasm only when total measured latency or reuse justifies download/memory cost |
| Manual erase/restore masks | Browser canvas/image-mask editing | Preserve source pixels and interactive responsiveness |
| Wear logging and combination recommendations | Pure TypeScript | No Wasm requirement |
| Strong wrinkle removal or flat-lay reconstruction | Optional separately configured image-editing adapter | Wasm alone cannot supply reconstruction or recover missing evidence |

ONNX Runtime Web supplies CPU Wasm and GPU WebGPU execution providers; Transformers.js wraps model inference and preprocessing/postprocessing. Pin library, runtime binaries and model versions together. Review model and dependency licenses, task suitability, supported operators, expected input resolution and normalization. A portrait-matting model is not automatically suitable for isolated clothing or fine jewelry. Choose the exact model in the feasibility ADR, not from a generic example.

#### Execution and memory policy

- Lazy-load runtime and model only when the user requests automatic cleanup; no model download on ordinary Today/Collection visits. Show download/initialization state and offer cancellation. Explain first-use download and that offline cleanup requires cached model/runtime assets.
- Use a dedicated Web Worker for heavy browser processing, with transferable buffers/ImageBitmaps and OffscreenCanvas where supported. Fall back to bounded main-thread work or manual cleanup when required APIs fail. Worker execution protects responsiveness; it does not by itself reduce computation time.
- Process one photo at a time on mobile; do not run every file in a batch concurrently. Reuse one initialized model session, bound decoded buffers, release intermediate tensors/image buffers and dispose the session on explicit cleanup cancellation or memory-related failure.
- Infer the mask at the model's supported resolution and resize/refine the mask onto the normalized source. Apply it to source pixels; do not replace them with a low-resolution model image. Document fine-edge quality loss; a larger output canvas cannot recover details absent from the mask.
- Wasm multithreading is optional, not a prerequisite. It requires compatible browser capabilities and cross-origin isolation. Begin with a working single-thread path; verify COOP/COEP, CSP, authentication redirects and model/worker asset loading together before enabling threads. Do not weaken CSP or authentication to make a runtime work.
- WebGPU availability is checked at runtime and by successful model/session initialization, not inferred from device name. Wasm remains a tested CPU candidate. Handle unsupported operators, initialization failure, cancellation, tab suspension and memory pressure with a clear fallback.
- Cache versioned public model/runtime assets separately from account-private photos; model caches must never contain user pixels. A local pipeline can keep inference on-device, but this app still uploads approved catalog images to its private application storage for account synchronization. Do not describe the whole app as device-only.
- No silent external fallback. If local processing is unsupported or too slow, retain manual/source workflow; offer a private-service or named external-provider option only under the existing configuration and consent rules. Client Wasm processing does not replace server validation/metadata normalization of untrusted uploads.

#### Phase-0 benchmark and phase-5 adoption gate

Prototype model/runtime compatibility in phase 0; ship automatic background removal only under phase-5 scope. Compare native browser operations, Wasm and WebGPU only for tasks/backends that genuinely support equivalent work. On the user's iPhone SE (2022), test Safari and installed PWA; also test a desktop browser. Record exact OS/browser/runtime/model versions, model download bytes, cold startup (including download separately), warm per-photo time, end-to-end preprocessing/inference/mask/export time, UI responsiveness, cancellation, batch behavior and memory/peak working set where measurable. Browser memory measurements may be incomplete; report unavailable measurements rather than claiming an exact peak.

Use the same representative source set for each backend: graphic/striped clothing, knit texture, pale/dark fabric, thin jewelry chains, reflective metal and complex backgrounds. Record human source/cutout edge review alongside timings. Do not trade altered lettering or missing links for a faster score. Show raw results, not an assumed Wasm speedup. Run sequential batches to catch memory accumulation and note thermal slowdown where observed.

The ADR selects runtime/model/backend, tested input size, cache policy and fallback based on actual results. If mobile performance or detail preservation is unacceptable, retain manual cleanup and defer automatic processing. No benchmark is currently completed and no phone latency is promised.

References: [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/), [execution/thread/worker options](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html), [Transformers.js](https://huggingface.co/docs/transformers.js/en/index), [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas). Verify supported versions during implementation.


## 6. Wear logging and saved combinations

- WEAR-01: A daily log belongs to a wearer and local calendar date. It contains zero or more confirmed item IDs. Suggested/saved/displayed items never count as worn automatically.
- WEAR-02: Release 1 supports one aggregate daily log, with optional note and occasion. Multiple outfits per day are deferred; schema should permit a future session table without changing historical dates.
- WEAR-03: Log through multi-select, repeat last logged day, saved combination, suggestion, or a direct 'Wore this' action on a single item. Logging one accessory never requires a saved outfit. All paths show the selected date and final items before confirmation. Recurring items are preselected only for confirmation.
- WEAR-04: One item counts at most once per local date. Repeated submits or offline retries do not increase counts. Empty draft is not a logged day; explicit 'nothing tracked today' completes a day with zero items.
- WEAR-05: Mark day complete or partial. An absent day means unknown. Statistics may count known item wears on partial days but must label coverage. Default new saved log is partial until the user confirms the day is complete.
- WEAR-06: Backdate/edit/remove logs. Do not allow future actual-wear logs; future combinations are plans and do not affect counts. Dates are date-only strings YYYY-MM-DD; timezone changes do not shift past dates.
- WEAR-08: Historical recording uses ownership/access validation, not current suggestion eligibility. Owned items in laundry, repair, lent, missing or archived state may be added to past dates with a current-status warning. Permanently deleted items cannot be newly selected; existing redacted entries remain placeholders. For today's manual logging, current unavailability also prompts a warning rather than denying the user's statement of actual wear. Suggestions still exclude unavailable items. tracked_since affects interpretation of missing data, not permission to record a known past wear; adding an earlier entry offers to move tracked_since backward with confirmation.
- WEAR-07: The item-level tracked_since defaults to date added, editable backward with a disclosure about missing history. Acquisition date is distinct. Before tracked_since, no claim of non-use is permitted.
- COMBO-01: Save named item combinations with optional occasion, season, favorite and note. Any number of optional accessories; no mandatory outfit slots for jewelry-only users.
- COMBO-02: A missing, unavailable, archived or revoked item marks a saved combination incomplete for current suggestions. Historical log entry follows WEAR-08 and can use owned archived/unavailable components. Offer substitutions for present-day planning and retain accessible items. Never silently replace before logging.
- COMBO-04: 'Wear again' loads an unchanged reviewed log draft; 'Make a variation' clones a combination into a new draft without changing the saved original. Item details link to saved combinations containing that item.
- COMBO-03: Sets can be added to a draft in one action but each component is logged separately after review. Save an edited suggestion without modifying the original saved combination unless explicitly chosen.

Acceptance: retrying log mutation creates one wear per item/date; backdating updates statistics; an owned shirt now in laundry or archived yesterday can be recorded as worn last week; a permanently deleted item cannot be newly selected; selecting a recurring ring alone does not write a log; removing a logged item recalculates counts.

## 7. Personal combination suggestions

### 7.1 Inputs and constraints

SUG-01: Inputs: date, mode (whole outfit, accessories only, complete selected items), locked anchors, occasion, season optional, warmth optional, and exploration mode familiar/balanced/varied. No external weather dependency in release 1. Defaults can remain unknown; do not require tagging every item.

SUG-02: Build from accessible, non-archived, currently available items only. Locked anchors stay fixed. Never relax availability, access control, or an explicit avoid-pair rule. Report impossible requests and offer specific adjustments. Unknown tags are neutral rather than automatic exclusions.

SUG-03: Personal slot templates use roles rather than category names: top+bottom OR one_piece; optional base/mid/outer layers, shoes, bag, headwear, neckwear, earrings, necklace, wrist and rings. A jewelry template has only user-selected roles, with at least one item total. Multi-item slots have explicit capacities: release 1 default necklace=1, earrings=1 pair, watch=1, bracelet=2, rings=3; configurable per user. Users may deliberately override slot limits in manual logs.

SUG-04: Preferences include favored/avoided colors, formality, mixed-metal preference (no preference/usually match/mix welcome), recurring items, pair favorites and hard pair exclusions. Do not encode universal fashion rules or demographic assumptions. Preferences are user-editable.

### 7.2 Baseline algorithm, version 1

Implement one pure TypeScript engine shared by browser and server with injectable date, integer seed, authorized data and preference schema. Revision 1.2 makes the browser the planned primary execution location for owned-item suggestions, initially using in-memory data. The server still validates all persisted references and mutations. Keep the same versioned engine, seed, hard constraints and golden outputs across runtimes; moving execution must not change scores. A server generation endpoint is optional and must fit the selected deployment profile. Current code still uses server generation until this migration is implemented. Stable input ordering is ascending item ID. Freeze PRNG and sampling implementation in phase 0 and store engine version and seed on each result; golden fixtures compare IDs/scores/reasons, not prose ordering alone.

Construction: first validate anchors and templates. Include all eligible saved combinations up to 100, ordered by explicit favorite then ID. Fill remaining candidate slots through seeded randomized depth-first slot filling, pruning hard exclusions immediately, up to 5,000 node expansions or 100 distinct complete candidates. A valid saved combination remains a fallback even if constructive search exhausts its budget. Deduplicate sorted item IDs. If no result and the finite search completed, return NO_VALID_COMBINATION; if budget was exhausted, return SEARCH_BUDGET_EXHAUSTED and offer simpler slots/anchors. Never assert impossibility from random sampling alone.

Rank features with weights approval 0.30, suitability 0.25, style 0.15, novelty 0.15, rotation 0.15. Omit an unsupported feature and renormalize remaining weights. With none supported, seeded candidate order supplies starter suggestions. Tie break by seeded hash of sorted IDs. Baseline formulas:

- Approval: each explicit latest combination like/dislike supplies 1/0; each explicit latest pair like supplies 1; average applicable observations. Hard avoided pairs are removed before scoring. Wear/save alone do not imply preference in v1. A new opposite explicit action supersedes the old one; no time decay in v1. Reset deletes these signals. Swaps and 'not today' are session-only.
- Suitability: for each selected dimension (occasion, season, warmth), compare only items with that tag. Match=1; explicit mismatch=0; average known item/dimension values. Warmth matches if selected 1–3 value equals item warmth; adjacent=0.5; difference two=0. Unknown tags are omitted. Hard user exclusions remain constraints rather than score penalties.
- Style: mean of applicable user preference observations: favored color match=1; avoided color match=0; metal preference 'usually match' gives 1 when all explicitly identified metal tones agree and 0.25 when mixed, supported only with at least two relevant items. 'Mix welcome' and 'no preference' introduce no metal penalty or reward. Colors absent from both lists are unknown. Avoided colors are soft unless the user explicitly marks them excluded.
- Novelty: compare candidate item set to each recorded or explicitly liked combination using Jaccard similarity; maximum similarity is S. Familiar score=S; varied=1-S; balanced=1-2*abs(S-0.5). Omit if there are no reference combinations. Historical daily logs can supply item sets regardless of completeness, but unknown days supply no negative signal.
- Rotation: use a 30-day window per eligible nonrecurring, nonsentimental, non-occasion-only item, beginning no earlier than tracked_since. Coverage C is complete days divided by window days; omit the item if fewer than 7 days tracked or C<0.5. Let W be distinct recorded wear days in the window; score=1-min(W/5,1). Average eligible scores and multiply by mean C. Partial-day known wears count in W, but partial days do not increase complete coverage. No last-wear bonus in v1, avoiding false neglect from missing logs.

Select the highest score, then prefer remaining candidates with at least one changed non-anchor item; return fewer than three if distinct choices are unavailable. Return only feature-derived reasons and label sparse-data output starter suggestions. These are proposed deterministic defaults, not scientifically validated styling rules; change only with a version bump and updated fixtures.

SUG-07: Each suggestion card has stable session ID, its own item set/seed, anchors and context. Rejecting or replacing one card preserves the other cards, current context and locked items. Provide targeted actions 'Suggest earrings', 'Add a necklace' and 'Complete selected items'. Session-level exclusions must not mutate long-term preferences. Save/like works independently of wear confirmation.

SUG-05: Feedback actions are like, dislike, avoid_pair, undo/reset, save, wear, swap and not_today. Persist explicit approvals/exclusions; usage actions remain usage facts, not inferred dislike. Never train across accounts.

SUG-06: Optional AI may rank an already validated candidate list or propose tags; reject unknown IDs, cross-user references and hard-rule violations. Timeout/invalid output falls back to baseline. No training service/vector database required.

Required golden scenarios: cold start produces valid starter results; explicit favorite pair outranks otherwise equal unapproved pair; explicit combination dislike lowers its approval score; mix-welcome profile has no mixed-metal penalty; low coverage contributes no rotation; two otherwise equal well-covered items favor the one with fewer recorded wears; anchors remain fixed; repair/laundry items never enter suggestions; jewelry-only template needs no clothing; dense exclusions distinguish completed no-solution search from budget exhaustion. Specify exact IDs and expected numeric feature values in phase-0 fixtures.

### 7.3 Optional personal coloring profile, later enhancement

Manual, opt-in fields only initially: undertone warm/cool/neutral/unsure (default unsure); hair-color label optional; eye-color label optional; contrast low/medium/high/unsure (default unsure); preferred metal finishes as a list; mode ignore/coordinate/contrast (default ignore). All are wearer-private, editable/resettable, with 'unsure' and skip paths. Treat coloring as subjective styling preference, not inferred ethnicity, objective suitability or a universal seasonal rule. Skin depth and undertone are distinct; no skin-depth inference is needed.

This is not part of baseline v1 scoring. A later engine version may use an explicitly user-approved color palette, weighted most for tops, hats, scarves, earrings and necklaces, less for distant items. Explicit likes, exclusions and chosen colors override coloring-based suggestions. Seasonal labels are optional shortcuts only. Hair changes update preferences without rewriting historical logs. Any future photo-assisted profiling requires its own consent, uncertainty and confirmation workflow; it must not run as a side effect of catalog-photo processing. No appearance profile or photos cross accounts or enter external context without selected purpose/consent.

## 8. History and usage insights

HIST-01: Show actual recorded wear counts, last recorded wear, popular combinations and items with few recorded wears. Date windows: 30, 90 days and custom; exclude dates before item tracking began. Show period and complete/partial/unknown day counts.

HIST-02: 'No recorded wears' is the label for zero data; use 'not worn' only for explicit user statements, not inferred gaps. Do not compare a newly added necklace's lifetime count directly against a year-old shirt without context. Allow category and occasion filters.

HIST-03: Calendar has distinct completed, partial, unknown and planned states. Planned combinations remain separate. No guilt messages, resale nudges or valuations. Optional goal: explore underused pieces; no automatic push reminders in release 1.

HIST-04: Item corrections and log edits recalculate aggregates. Use source wear entries as truth, not independently mutable count fields. Derived caches must be rebuildable.

## 9. Multiple users, authentication and privacy

### 9.1 Identity

Use one application, one shared D1 database with explicit owner/wearer columns, and one private R2 bucket. Default family deployment authentication is Cloudflare Access in front of the same-origin Worker application, validating its assertion with a maintained JWT library and configured issuer/audience/JWKS. Map verified issuer+subject to an immutable internal user ID. Never use a submitted email/user ID or an unverified header as identity. Email is display/contact metadata; changes must not remap ownership automatically. Production permits only configured identities; the app has no public signup initially.

Identity is behind an adapter to permit another managed OIDC provider later. Local development uses explicit fixture accounts only in a separate local build/environment, never a header-controlled bypass in production. Verify deployment auth routing before release, including Worker alternate hostnames. A valid login identifies a user; every record and media access still needs authorization.

### 9.2 Authorization matrix

| Resource/action | Owner/wearer | Other private user | Shared recipient, later | Household organizer |
| --- | --- | --- | --- | --- |
| Item read/edit | Own read/edit | Denied | Read shared projection only | No implicit access |
| Item media | Own read | Denied | Explicitly shared images only | No implicit access |
| Daily logs | Own read/edit | Denied | Denied | Denied |
| Preferences/feedback | Own read/edit | Denied | Denied | Denied |
| Export/import/delete | Own only | Denied | Cannot export owner assets | No implicit access |
| Membership | Own membership view | Denied | Limited household directory | Manage membership only |

All collection queries, counts, search, media delivery, job status, logs, suggestions and exports enforce this matrix server-side. Non-accessible object IDs return 404 to avoid existence disclosure. Use prepared SQL and explicit ownership predicates or centralized authorization checks. Do not rely on UUID secrecy. D1 is not assumed to supply automatic row-level security.

### 9.3 Device privacy

Personal phone remains signed in subject to identity-provider policy. Shared devices use authenticated account switching; there is no PIN-only profile chooser in release 1. Before switching, warn if mutations are pending and offer sync or explicit discard. Clear per-user IndexedDB stores, object URLs and private media on logout; never show prior-user screen content while validating a new session. Cache only the public shell in service-worker CacheStorage. Store permitted private offline data in account-namespaced IndexedDB, never a global image cache.

Offline access is convenience for a trusted personal device, not strong protection against another person controlling the same unlocked browser. Disclose this and offer 'disable private offline storage'; default disabled until the user enables trusted-device storage. On shared devices keep it disabled. Once offline, revocation cannot erase already downloaded bytes; reconcile and purge revoked data on reconnect and explain this limitation before optional sharing.

## 10. Optional household sharing and borrowing (phase 6)

Not required for the core release. Household membership supports discovery of eligible recipients only. Owners grant item-level view or borrow permission; fields shared are name, category, relevant styling tags, availability and specifically selected photos. Description/storage/private notes and owner's wear history are excluded. Do not share detailed photos by default.

Borrowing state: requested → approved → checked_out → returned; alternatives declined/canceled. Only owner approves and checks out; borrower can request return; owner confirms it. At most one active checkout per item, enforced atomically. Availability for others is derived from the checkout. No future reservations initially. An owner can revoke view access; active loans remain in a restricted return workflow until resolved without exposing other private data.

A borrower records use under their own daily log. An owner sees checkout status, not the borrower's outfit/date history. After revocation, retain only a generic 'unavailable shared item' placeholder in the borrower's history; remove photos and descriptive snapshots. Do not retain other users' assets in exports. Deleting an owner account redacts references in other users' logs and removes grants and media. Shared suggestions require online permission/availability revalidation before confirming present-day use; phase-6 sharing does not support offline borrowed-item logging. Historical shared wear additionally requires a recorded checkout interval containing that local date, interpreted in the borrower's stored log timezone, and an active view grant when first adding the entry. Revoked items cannot be newly added. Permission at a past date is never inferred from current availability alone.

## 11. Data model and invariants

Use UUIDs generated by trusted code or validated client IDs for offline creation; UTC ISO timestamps plus integer revision on mutable records. Dates for wear/planning are date-only. Use explicit foreign keys where supported, unique constraints and indexes. Category attributes and preferences have schema versions. Imported domain records carry import_batch_id nullable; all reads, insights, exports, recommendations and sync projections include only records with no batch or an active batch. Treat the following as logical tables; migrations may split fields while preserving semantics.

| Table | Main columns and constraints |
| --- | --- |
| users | id, display_name, timezone IANA, preferences_json, revision, created_at, deletion_state |
| identities | id, user_id, issuer, subject; unique(issuer,subject) |
| items | id, owner_id, category, subcategory, name, attributes_json, tags_json, status, tracked_since, acquired_date, favorite, sentimental, recurring, primary_media_id, archived_at, deleted_at, revision |
| media | id, owner_id, item_id, source_id nullable, role, object_key, mime, dimensions, bytes, checksum, pipeline_json, approval, deleted_at |
| processing_jobs | id, owner_id, source_id, kind, settings_hash, state, attempts, error_code, consent_version, pipeline_version, timestamps |
| item_sets / set_items | owner_id, set ID/name; unique(set_id,item_id), same owner release 1 |
| combinations / combination_items | owner_id, name, context_json, revision; unique(combination_id,item_id) |
| daily_logs | id, wearer_id, local_date, coverage partial/complete, note, occasion, revision; unique(wearer_id,local_date) |
| wear_entries | daily_log_id, item_id nullable, redacted flag; unique(daily_log_id,item_id) when item exists |
| planned_combinations | owner_id, local_date, item_ids/context, revision; never counted as wears |
| pairing_rules | owner_id, item_a, item_b, kind like/avoid; canonical ordered pair; unique(owner,pair,kind) |
| feedback | owner_id, combination fingerprint, engine_version, action, selected item IDs, created_at |
| mutation_receipts | user_id, mutation_id, request_hash, response/status, expires_at; unique(user_id,mutation_id) |
| account_sync_state | user_id primary key, next_sequence, retained_from_sequence, active_import_id nullable |
| change_journal | user_id, sequence, entity_type, entity_id, revision, action upsert/delete/import_activated, committed_at; primary key(user_id,sequence) |
| import_batches | id, user_id, export_id, mode restore_empty/items_only, state validating/staged/committing/rolling_back/active/failed/canceled, manifest_hash, progress, reserved_bytes; unique(user_id,export_id,mode) |
| imported_record_map | import_batch_id, source_id, target_id, type; unique(import_batch_id,type,source_id) |
| job_dispatch_outbox | job_id unique, kind, next_dispatch_at, published_at; commit with job creation |
| deletion_ledger | opaque principal/object ID, deletion time, retain_until; retained independently to filter supported backups |
| consents | user_id, purpose, provider, policy_version, granted/revoked timestamps |
| household tables later | households, memberships, item_grants, loans; no implicit collection privileges |

Invariants: all combination/set items authorized; wear_entries wearer derives from log, never client owner; media item/source owners agree; source_id cannot form cycles; primary photo must belong to item and be ready/approved or source; derived jobs cannot reintroduce deleted sources; clients cannot set revision arbitrarily. Index at least items(owner_id,deleted_at,category), daily_logs(wearer_id,local_date), media(owner_id,item_id), job(owner_id,state), entry(item_id,daily_log_id). Add indexes based on measured queries, not speculative scale.

Item removal defaults to archive. Explicit permanent item deletion removes media and metadata and redacts historical entries; explain count loss first. Account deletion marks account inactive, immediately denies access and jobs, and queues deterministic cleanup of records/objects within 7 days. Backups can retain deleted bytes up to documented 30-day rotation; reapply deletion ledger on restore. Acknowledge deletion only after its durable job is recorded. Define this behavior in UI and operations docs.

## 12. API contract and validation

Same-origin /api/v1 JSON API. All endpoints authenticated except health and static shell. JSON errors: {error:{code,message,fieldErrors?,requestId}}. Dates, enums and payload sizes validated with shared schemas. Responses omit storage keys/secrets. Paginate lists with cursor and default 50/max 100; stable ordering. Unknown unauthorized IDs give 404. Rate-limit account writes and processing.

| Endpoint | Contract |
| --- | --- |
| GET/PATCH /me | Current profile/preferences; PATCH requires revision |
| GET/POST /items | Filtered personal list/create; client mutation ID for offline creates |
| GET/PATCH/DELETE /items/:id | Read/update/archive or explicit permanent deletion; conditional revision |
| POST /items/:id/media | Bounded upload to normalized private storage; return media/job state |
| GET /media/:id | Authorized binary response; no shared CDN cache |
| POST /media/:id/process | Validated operation list, consent and source ownership; async job |
| GET /processing-jobs/:id | State and candidates; owner only |
| POST /processing-jobs/:id/review | Approve/reject candidate, optional primary-image choice |
| GET/PUT/DELETE /daily-logs/:date | Full daily log read/conditional replace/remove; item IDs + coverage |
| GET/POST /combinations | Personal list/create |
| GET/PATCH/DELETE /combinations/:id | Personal read/edit/delete |
| GET/PUT/DELETE /plans/:date | Future plan, independent of daily log |
| POST /suggestions | Context, anchors, seed optional; returns up to 3 validated results |
| POST /feedback | Explicit action and authorized item IDs; idempotent |
| GET /insights | Date/category scope; counts plus coverage and tracking-window context |
| POST /exports | Owner-only export job; GET /exports/:id and /exports/:id/download |
| POST /imports/validate | Start restore_empty or items_only session; validate complete manifest, return plan/errors and quota requirement |
| POST /imports/:id/commit | Confirm plan; durable job receipt; empty-account precondition and atomic activation |
| GET/DELETE /imports/:id | Owner-only progress/cancel; cleanup invisible staging; DELETE requires revision |
| POST /imports/:id/parts/:number | Bounded streamed part upload; 1-based integer; checksummed and retry-safe |
| GET /sync | Account-scoped fixed-event-boundary pages or initial reconciliation; section 13 |
| DELETE /me | Reauthenticated account-deletion request; durable job receipt |

Each create/update/delete mutation carries a mutation ID. PUT/PATCH/DELETE require base revision (zero for a new daily log), and successful responses return the committed revision; DELETE is tombstoned until cleanup as specified.

All state-changing requests use application/json or a defined multipart upload, strict same-origin Origin checks and appropriate CSRF protection for cookie-backed identity. No GET mutations. Return 409 on revision conflicts and 422 for invalid data. Atomic daily-log replacement validates all item access before any write. Use the database-supported transactional batch/CAS pattern and test rollback on stale revision or invalid entries; do not assume a series of awaited queries is atomic. Entity changes, mutation receipts and journal entries must commit together. Prototype concurrent CAS rollback and idempotent replay before schema freeze. Auth failures return 401 and stop retries.

## 13. Offline synchronization and concurrency

### 13.1 Offline actions and suggestions

Server is authoritative. Offline reads use last synced data only on explicitly trusted personal devices. Support manual metadata entry/edit, saved combinations and owned-item logs. Queue photo drafts within local storage budgets; show pending upload separately and do not promise iOS background transfer. External processing and sign-in require online access.

Run the shared pure recommendation engine on-device against the last completely synchronized owned-item metadata snapshot, overlaid with the account's local edits. Label 'Using your last synced collection' and last successful sync time. Availability is last known. Exclude locally known archived/unavailable and all shared/borrowed items. If required catalog/preferences snapshot is incomplete, offer fully cached valid saved combinations or manual logging with an incomplete-cache message; never claim the full collection was searched. Missing thumbnails show placeholders; metadata completeness and image completeness are separate. Trusted-device settings expose 'available offline' state and a sync action.

### 13.2 Journal, reconciliation and cursors

Each visible mutation atomically writes entity revision/tombstone, mutation receipt, account sequence increment and change_journal entries. Multiple affected entities get ordered entries in the same commit. A journal sequence cannot become visible before its data/receipt. All writes, including background output publication, settings and deletion, use this boundary. Prove the D1-compatible transactional CAS pattern; do not approximate with timestamps or independent awaited queries.

Incremental GET /sync fixes upper_sequence H from committed account state and pages ascending entries with last_sequence < sequence <= H. Account-bound opaque cursor carries H and last_sequence; commits after H belong to the next cycle. Hydration may return a current entity newer than H only with its actual revision/latest sequence; clients never overwrite newer revisions with older. A deletion after H may hydrate early as a tombstone; replay remains idempotent. This is a fixed event boundary, not historical record snapshots. Use a consistent primary/session read path so replica lag cannot expose a journal event before its data.

Initial or expired-cursor reconciliation captures H, pages authorized visible records by stable ID, then replays all changes after H through another fixed high-water boundary before marking metadata complete. Remove local server-backed IDs absent from the reconciled set; keep outbox overlays separate. Cursors are integrity-protected and account scoped, expire after 30 days. Retain journal/tombstones at least 35 days; stale cursor gives SYNC_RESET_REQUIRED and never discards local work.

Import activation emits one import_activated event requiring full metadata reconciliation; staged chunk writes emit no visible entity events. Account deletion denies sync immediately and purges device data on reconnect.

### 13.3 Replay and conflicts

Each mutation has UUID mutation_id, entity ID, base_revision and payload hash. Receipts retained 30 days; local outbox age limited to 14 days. Server checks receipt BEFORE revision validation: same ID/hash returns original outcome, changed hash gives MUTATION_ID_REUSED. A successful response lost before a newer edit therefore replays successfully instead of applying twice.

Reconnect order: verify account; retry already-dispatched outstanding requests with original IDs; fetch/reconcile changes without overwriting local overlays; rebase unsent nonconflicting changes; push dependencies (item before media/log); pull again. An already-dispatched payload is immutable. Older outbox entries without receipts require reading current state and user-reviewed reconciliation before assigning a new mutation ID; never blindly repeat effects.

409 opens local/server comparison. Daily-log union is a preview only. Delete/edit conflicts cannot automatically resurrect items. Auth expiry preserves trusted-device drafts but requires reauthentication online. Explicit logout syncs or requires explicit discard, purges private data in all tabs, revokes object URLs and clears rendered content. Use account broadcast plus persistent logout epoch checked on focus; another tab cannot repopulate the cache after logout. Cancel logout to retain unsynced work. Namespaces are not encryption.

### 13.4 Verification

Before schema freeze, test entity+receipt+journal atomicity, duplicate dispatch, response loss after commit, newer edit before retry and rollback on CAS failure. Before offline release test mutation/deletion between pages, expired cursor reset, tombstone retention, stale outbox, import activation during sync and multi-tab logout.

## 14. Export, import and operational recovery

### 14.1 Backup format and bounded transfer

Include owned items, source/approved media, sets, combinations, plans, wear history, preferences and explicit feedback. Exclude credentials, sessions, provider keys, consents (must be granted again), grants and other users' media. Redacted references stay generic. manifest.json includes format, schema_version, export_id UUID, created_at UTC, app_version, source namespace, record counts and each file's path, byte count and SHA-256 checksum using established libraries.

Name parts wardrobe-export-20261225T190000Z-part-001.zip. Each valid ZIP part is <=100 MiB compressed, <=250 MiB expanded and <=10,000 entries; media files obey upload limits. Separate root manifest lists 1-based part number/count, filename, bytes and whole-part checksum; parts carry matching export_id/manifest revision. Max 100 parts per session, further limited by quota. Validate all parts before activation; reject missing/extra/mixed-export parts, conflicting duplicate paths, traversal, symlinks, unsupported schemas, excessive expansion or corrupt bytes. Identical part retry is accepted; different bytes for same part number are rejected.

Use bounded/streamed transfer, not an in-memory full-account ZIP. Phase 0 selects and measures the exact transfer/ZIP implementation and deployment request limits; lower part size if required. Checksums establish integrity, never ownership. Optional CSV export escapes spreadsheet-formula-leading cells.

### 14.2 Initial import modes

| Mode | Preconditions | Result |
| --- | --- | --- |
| restore_empty | No visible items, logs, sets, combinations, plans or feedback; profile/identity may exist | Restore content/dates with remapped IDs and references; keep current identity; review preference changes |
| items_only | Any account; select items; quota available | Add selected items/photos only, with no logs, sets, combinations, plans, feedback or account preferences |

History merge and replacement restore are deferred. Restore to a nonempty account returns RESTORE_REQUIRES_EMPTY_ACCOUNT without changes; offer items_only explicitly. Repeated (account,export_id,mode) returns existing session/result, not duplicates; canceled/failed session resumes the same batch ID. Source-owner IDs always map to current authenticated user. Similar image hashes from unrelated archives never establish duplicate physical items.

Dry run reports selected mode/items, counts, date range, quota, unsupported fields and errors. Do not copy authentication or consents. Unsupported newer schema refuses commit; supported extension fields remain uninterpreted. Do not improvise unions for the unique(wearer_id,local_date) constraint.

### 14.3 Staging and atomic visibility

Reserve quota; validate parts and a stable ID map in physically isolated import-owned raw-record/blob staging. Before locking, never insert imported daily logs or other constraint-bearing rows into ordinary domain tables. Raw staging is outside normal queries and cannot leak through counts, suggestions, sync or export.

For restore_empty, atomically claim account_sync_state.active_import_id and recheck emptiness BEFORE the first domain-row insertion. Then copy validated records in resumable chunks with import_batch_id; every read excludes those rows until batch activation. Block all conflicting domain writes with IMPORT_IN_PROGRESS while copying/activating or rolling back; preserve identity/profile access and cancellation requests. Visibility filters alone do not bypass unique(wearer_id,local_date). For items_only, existing edits may continue because imported item/media IDs are new and no logs or unique names are copied. At completion validate references/checksums, flip batch to active, release restore lock and append import_activated atomically; recheck emptiness excluding batch. This visibility switch is the commit point, followed by full reconciliation.

Failure/cancel before domain copying removes isolated staging without locking normal writes. Failure/cancel after copying starts moves batch to rolling_back and keeps the account write lock until every batch-owned domain row that can affect live unique/FK constraints is removed. A durable rollback job resumes after crashes; readers still see prior visible data, while writes get explicit IMPORT_IN_PROGRESS with rollback status. Cancellation receipt acknowledges a durable request, not completed cancellation. UI says 'Canceling restore—finishing cleanup'; only after constraint-bearing cleanup can batch become failed/canceled and lock release atomically. Unreferenced blob cleanup and quota release may finish asynchronously afterward. Cleanup predicates include batch ID and cannot delete a later live record. Never unlock merely because a worker lease expired; the sweeper resumes rollback. Account deletion wins; an already active batch cannot be canceled into partial deletion.

Acceptance: stage a hidden dated log after acquiring lock, cancel and delay rollback; ordinary same-date creation must receive IMPORT_IN_PROGRESS (never a raw uniqueness failure). Finish domain rollback/unlock, create a live same-date log, then delay/run blob cleanup and verify the live log survives. Also test a normal write racing before lock acquisition, interruption at every copy/activation step, cancellation, repeated parts and stale-worker output.

### 14.4 Recovery

Backup and empty-account restore are required before online alpha readiness. Phase 4 validates robust large/multipart transfers, automated operational recovery and repeat drills. A downloadable archive is not a verified backup until restore succeeds. Sources and approved images must be included; database-only recovery is insufficient.

Separate dev/staging/production, migrations and credentials. Proposed recovery point 24 hours and recovery time one day at family scale; verify in an isolated drill. Database/object policies must agree. Backups retain deleted bytes at most documented 30 days; retain an independent deletion ledger long enough to filter every supported restore point and apply it before data becomes readable. Log request IDs, timings and opaque IDs, not images, notes, tokens, email or styling descriptions. Jobs follow section 5.8 executor/quotas. Never recover account ownership from submitted email alone.

## 15. Architecture and repository layout

Recommended implementation: TypeScript in browser and Worker, vanilla DOM/CSS with Vite for bundling, D1 SQL migrations, private R2 media, IndexedDB for trusted-device cache/outbox, service worker for shell assets only. Apply the free-first allocation in section 1.3 and ADR 0004: browser-primary suggestions/counts, committed-record updates and journal deltas, and direct non-sensitive static assets after header/routing checks. D1/R2 remain the default private stores. Use maintained small schema/JWT/ZIP libraries when justified. No UI framework, custom identity system or autonomous agent required. A separately hosted processor is optional and must be justified by the selected trusted pipeline. The existing native Node/sharp adapter is a local feasibility candidate, not a provisioned service. If a Python processor is selected, use uv for that component. Prefer operational simplicity over adding a service for optional previews. Browser photo runtime selection and Wasm/WebGPU benchmarks follow section 5.9; these do not change the pure-TypeScript application/recommendation architecture or the mandatory server upload-validation boundary.

Suggested layout:

- src/client/: routes, views, components, capture, offline, styles
- src/server/: auth, routes, repositories, authorization, media, jobs, sync
- src/shared/: schemas, dates, types, category definitions
- src/recommendations/: pure candidate generation, constraints, scoring, explanations
- src/imaging/: contracts, basic transforms, provider adapters, provenance
- migrations/: sequential SQL migrations
- tests/: unit, API integration, browser workflows, synthetic image fixtures
- docs/: PRD, IMPLEMENTATION_PROGRESS, ADRs, deployment, operations, photo-validation
- wrangler configuration with separate bindings; no secrets committed

Include scripts for dev, build, typecheck, lint, unit tests, API integration and browser smoke tests. Lock dependency versions and document runtime. The server processing adapter accepts bounded source bytes plus an operation/settings schema and returns derivative bytes, dimensions and provenance; internal authentication, timeouts, cancellation and error codes are required. Never expose a general URL-fetch or arbitrary-command endpoint. Before provisioning any external processor, document what leaves the private storage boundary.

Feature flags: householdSharing=false, externalPhotoProcessing=false, enhancedPreviews=false; basic local image tools and deterministic recommendations always work. AI failures cannot block logging or browsing. Use a mock adapter only in tests/demo, never as a production successful result.

### 15.1 GitHub separation decision

The existing repository can hold source, small shared registries and synthetic fixtures. Split public reference data into another repository only when independent ownership/release/versioning justifies it. Prefer reviewed build-time bundling over an unnecessary runtime dependency. GitHub Pages is an alternative public-shell host, not the default, because free Cloudflare Static Assets preserves the existing same-origin API shape. Pages migration requires explicit API-origin/authentication/CORS/Safari validation and cannot publish private data. No new repository is required or created by this PRD.

A private Git-backed JSON store is technically possible through a server-side, repository-scoped integration, but would need a new concurrency/transaction/replay, rate-limit, indexing and historical-deletion design. Repository folders are not per-user access controls. Do not embed repository credentials in the browser or use public Pages/Raw URLs for private content. D1 remains selected unless a separate synthetic prototype and ADR demonstrate a better total-cost/correctness trade-off. See the dedicated assessment for optional encrypted backup use and its retention constraints.

## 16. Nonfunctional requirements and verification

Targets are acceptance budgets, not measured promises: Today and Collection usable within 2 seconds after shell load on a midrange phone with cached metadata; online own-item log response under 1 second at pilot scale under normal connectivity; deterministic suggestion computation under 500 ms for 1,000 items using bounded candidates; normal first-party scripts under 250 KiB gzip excluding optional lazy-loaded image modules. Initial collection page loads thumbnails for the visible window, not all originals. Processing is async when above a short request budget; show progress or queued state without fabricated percentages.

Test on desktop Chrome and Firefox plus real iPhone Safari and installed PWA. Automated WebKit tests supplement, not replace, iPhone checks. Include camera permission denial, HEIC fallback, memory pressure, interrupted uploads, browser refresh, offline restart, account switch and stale service-worker update. Never cache private API responses in a shared edge cache; private media response uses private/no-store. IndexedDB caching is explicit application behavior and logout purge must be tested independently.

Security/functional test matrix:

| Area | Required evidence |
| --- | --- |
| Isolation | User B cannot list/search/count/read/edit/export A's data, images, jobs or feedback using guessed IDs |
| Authentication | Missing/invalid/expired/wrong-audience tokens rejected; local fixture identity unavailable in production |
| Logging | Idempotent retry; partial coverage; backdate; future rejection; timezone and DST boundaries |
| Suggestions | Constraint invariants, tiny collections, unknown attributes, jewelry-only, anchors, unavailable items, deterministic seed |
| Photos | Orientation, stripped metadata, corrupt files, oversized dimensions, thin chains, dark/white fabric, graphics, clipping warning and revert |
| Concurrency | Two-device edit conflict, delete/edit conflict, duplicated request, stale outbox, sync cursor expiry |
| Portability | Round-trip export/import into another account with new IDs, checksums, identical wear dates/counts, all owned photos |
| Deletion | Late processing result discarded; media no longer served; other references redacted; backup restore respects deletion ledger |
| Accessibility | Keyboard, screen reader, contrast, focus, reduced motion |

Photo review set: at least 20 consented or synthetic fixtures covering jewelry reflections, chain links, gem facets, metallic watch, patterned and graphic garments, knit/pleated/distressed fabric, blur, occlusion and overexposure. Store fixture provenance/licenses. Mark expected operations and failure cases. Human approval is required for fidelity-sensitive enhanced outputs; do not claim a numerical accuracy target without labeled evaluation. Record which outputs were rejected and why. Do not use generated fixture success as evidence of real-camera performance.

## 17. Release boundaries and implementation phases

Three milestones: online alpha (phases 0–3 with verified backup/restore), reliable family release (phase 4), photo enhancement (phase 5). Household sharing is optional phase 6. Reserve journal/schema boundaries in foundation, but do not postpone useful online workflows until offline support is finished.

| Phase | Deliverables | Exit criteria |
| --- | --- | --- |
| 0 Foundation | Identity isolation, typed schemas/settings, journal/CAS prototype, executor/transfer/image-runtime ADRs, scoring fixtures, free-first measurement/operating-profile decision | Two-account isolation; atomic journal/replay proven; real normalization measured; actual resource evidence and selected profile documented |
| 1 Catalog/basic photos | Categories, guided capture, normalized sources, crop/light controls, private media, search/archive | Real iPhone/file fallback; metadata stripping; isolation; no unavailable enhancement controls |
| 2 Wear/combinations | Daily logs, recurring confirmation, combinations/plans/history; small backup+empty-account restore | Retry/date safety, historical unavailable/archived-item entry, full photo/history round trip; early online use |
| 3 Suggestions / online alpha | Browser-primary pure baseline, anchors/accessory-only requests, swaps, defined scores and feedback, committed-record updates | Golden scenarios across runtimes, real phone responsiveness, search-budget outcomes, usable two-account flow without AI |
| 4 Reliable family release | Offline local suggestions/logging, journal sync/conflicts, multi-tab logout, robust multipart recovery, accessibility/pilot | Concurrent pagination/deletion/replay tests; isolated restore; two-account 14-day pilot |
| 5 Photo enhancement | Masks/manual correction, glare warnings, experimental smoothing, optional enhanced flat lay | Operation matrix and representative real-photo evaluation; consent/source/revert intact |
| 6 Household sharing | Selected grants, projections, online borrowing/returns | Checkout races, historical-loan permission, revocation and no wearer-history leakage |

Backup is staged, not deferred: phase 2 must restore a pilot-size collection; phase 4 verifies large/multipart handling and operational recovery. Private authorization begins in phase 0. Job-backed minimum media/export/import paths are implemented before their first dependent release; the executor cannot wait until photo enhancement.

Re-estimate after phase-0 spikes. Provisional ranges: online alpha 60–100 developer hours; reliable family release adds 50–100; photo enhancement adds 30–80; sharing adds 25–50. These supersede the earlier combined estimate, not delivery commitments. At eight hours/week, alpha is roughly 8–13 weeks and reliable core 14–25 weeks total. Runtime fallbacks, transfer constraints and device access may change this. The 14-day pilot is elapsed validation time, not a code-generation task.

## 18. Decision log and unresolved environment inputs

Fixed defaults: private accounts, deterministic browser-primary suggestions as the target, free-first measured operation with an optional low-cost fallback, D1/private R2 authority, no commerce, optional external photo processing, no hidden generative edits, aggregate daily logs, no custom auth, no automatic profile-based access. Later changes require an ADR explaining migration and privacy effects.

Environment inputs to resolve during implementation, not blockers to local development: deployment account/domain and existing subscriptions/allowance consumption; Access issuer/audience and permitted identities; physical device testing availability; chosen server normalization library/service; optional photo provider, consent wording, license and budget. Do not invent these values. If no repository is supplied, create a local project and provide a reviewable artifact; do not silently select an unrelated existing repository.

Future choices: multiple outfits/day, reminders, offline advanced photos and convenience profiles deferred; borrowing phase 6; weather context manual; opt-in coloring section 7.3 later. Restore/import modes, journaling, historical validation and offline suggestion behavior are fixed defaults and need not be reopened.

## 19. Source context and evidence limits

See [the comparable-app review](https://github.com/jschell/Ideas-for-projects/blob/main/wardrobe-wear-and-combinations/COMPARABLE_APPS.md) for the official-source benchmark review and adopted patterns. These are vendor-documented workflows, not hands-on quality validation. They do not replace our isolation, restore or image-fidelity acceptance tests.

Inspiration: https://mas.to/@carnage4life/117847643318970163 and earlier planning post https://mas.to/@carnage4life/117838298546126072. The latter's video labels itself a concept demo with sample history and illustrative prices; it is not evidence of working recognition, image-fidelity guarantees or marketplace integrations. This PRD intentionally focuses on wear and combinations following the user's refinements, and adds explicit photo requirements requested later.

Primary platform references checked 2026-12-25 (recheck runtime details during implementation):

- Cloudflare Access assertion validation: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- D1: https://developers.cloudflare.com/d1/
- R2: https://developers.cloudflare.com/r2/
- Browser storage quotas/eviction: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- Segmentation and mask generation background: https://huggingface.co/docs/transformers/tasks/mask_generation

Architecture, scores, budgets and estimates in this document are proposed decisions, not vendor guarantees or measured results. No photo model or provider is endorsed by the source posts.

## 20. Implementation progress template and next-conversation prompt

This is the historical initial starter template. The existing docs/IMPLEMENTATION_PROGRESS.md is authoritative for actual implementation state; do not reset its completed evidence from this table. Add the revision-1.2 free-first tasks without claiming the architecture migration is already implemented.

| Phase | Status | Commit/PR | Verification | Remaining/blockers |
| --- | --- | --- | --- | --- |
| 0 Foundation | Not started | — | — | Typed contracts, atomic journal/replay, durable jobs, image/transfer spikes |
| 1 Catalog/photos | Not started | — | — | Guided capture and faithful source pipeline |
| 2 Wear/combinations | Not started | — | — | Daily usage, saved combinations and verified small backup/restore |
| 3 Suggestions | Not started | — | — | Golden-scored rules, anchors, feedback, stable suggestion cards |
| 4 Reliability/pilot | Not started | — | — | Offline engine, journal sync, multipart recovery and device evidence |
| 5 Photo enhancement | Not started | — | — | Masks, glare and smoothing validation |
| 6 Household sharing | Not started | — | — | Optional explicit sharing and borrowing |

Maintain: current branch/commit; last passing commands; migrations applied; environment variable names without values; representative screenshots or demo steps; unresolved defects with severity; photo adapters and license/runtime findings; next three concrete tasks; deviations with ADR links. Record actual tests, not intended tests. Keep a separate manual-device checklist with device/browser versions and dates.

Suggested prompt for the next conversation:

> Implement revision 1.2 of the wardrobe wear-and-combinations PRD, including the free-first goal and ADR 0004. Read the GitHub storage assessment and MVP workflow validation scope; do not silently substitute a Git-backed database or mistake demo states for release evidence. Read it completely and inspect the supplied repository and its instructions. Resume from the current phase-0 evidence and progress document, preserve completed work, and work sequentially through the core release with regular commits and progress updates. Build real capture/processing fallbacks, private multi-user isolation, deterministic suggestions, and tests for meaningful invariants. Keep advanced photo enhancement and sharing behind their phase gates. Use the specified defaults, restore_empty/items_only modes, journal/replay contract, historical-log validator and local offline engine instead of reopening routine product questions. Resolve missing deployment/provider credentials only when needed; do not enable external image transmission or publish private data implicitly. Report exactly what is implemented, verified, blocked and next.

### Core release completion checklist

- [ ] Separate accounts and all private endpoints/media enforce ownership.
- [ ] Clothing, jewelry and accessory categories work independently.
- [ ] Camera/file capture, normalized source preservation, metadata stripping and conservative edit review work on iPhone.
- [ ] Glare/smoothing controls accurately reflect implemented capability; enhanced previews cannot replace sources silently.
- [ ] Wear logging is quick, date-correct, retry-safe and explicit about coverage.
- [ ] Saved combinations and deterministic suggestions work without AI.
- [ ] Personal feedback never crosses accounts.
- [ ] Offline policy, conflict handling and logout purge are verified.
- [ ] Empty-account data+photo restore and additive items-only import are demonstrated; history merge/replacement remain unavailable.
- [ ] Journal/receipt atomicity, pagination races, multi-tab purge and durable-job recovery are demonstrated.
- [ ] Basic photo operations and later enhancement gates match section 5.7; mask edits preserve source pixels.
- [ ] Pilot findings and photo-fidelity limitations are documented.
- [ ] Deployment and operations instructions permit another conversation to resume without hidden context.

### Revision 1.2 planning checklist

- [ ] Existing account costs and shared allowance usage recorded; free-only/paid-fallback decision explicit.
- [ ] Browser-primary engine/counts and committed-response refresh implemented without weakening server authority.
- [ ] Static asset headers, private routing and alternate-host protection verified before asset-first configuration.
- [ ] Actual deployed Worker CPU/database growth and real iPhone responsiveness measured.
- [ ] Selected trusted photo backend proves complete normalization; quota/cancel/failure states remain honest.
- [ ] Onboarding bursts, backup/staging footprint and retention are included in cost accounting.
- [ ] GitHub reference-data/Pages/private-JSON alternatives remain consistent with the selected authority and privacy contracts.
- [ ] Workflow mock uses isolated synthetic content and reports simulated versus real capabilities explicitly.
