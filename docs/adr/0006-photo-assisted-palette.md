# ADR 0006: On-device photo-assisted personal palette

Accepted 2026-12-25. The local-only/GitHub Pages build now includes Settings → Assess colors from a self-photo. This extends the manual-profile requirement in PRD 7.3 for this build only. Cloud account photo assessment remains outside the release.

## Guided workflow and consent

The person explicitly opens the assessment and selects a JPEG, PNG or WebP photo (12 MB and 40-megapixel input limits; HEIC requires JPEG conversion). The browser decodes the source, draws a bounded, at-most-960-pixel sRGB canvas, and releases its object URL. It does not first save/re-encode the selfie as a catalog item. All processing is JavaScript/Canvas on device; no model, external request, face recognition, race/ethnicity inference or API key is involved.

Guidance recommends even daylight without mixed light, filters or heavy shadows. A manually sampled neutral gray reference is optional. Three to five distinct skin patches are required; hair, eye and reference patches are optional. The person chooses the patches; no automatic skin detection is implied. Tap/pointer sampling and keyboard arrows/Enter are supported, with numbered color swatches, undo and reset. Retaking clears samples/results. Closing clears the canvas, file input and in-memory samples; pending decodes are discarded when the dialog is closed or replaced.

Patch medians reduce isolated pixel influence. The analysis uses linear sRGB and D65 Lab conversions, highlights clipped samples, warns about inconsistent patches/missing reference and optionally applies a modest linear-channel reference correction. A dark, clipped or strongly colored reference is rejected rather than aggressively corrected. Thresholds are conservative heuristics, not calibrated confidence estimates. Measurements show photographed skin hue and optional skin/hair lightness contrast. Eye samples appear as measured swatches; they do not silently alter scoring or classify the person.

## Interpretation boundary

This is an experimental photo-assisted palette comparison, **not an automatic undertone or seasonal-color classifier**. Warm, cool and balanced are curated comparison sets offered to everyone, not inferred labels. The user compares swatches beside the photo, selects a set, removes unwanted colors, names it and acknowledges uncertainty before saving. Undertone and personal coloring notes remain manually editable and are not overwritten. No skin tone implies what someone may wear. Real camera/lighting, screen rendering, hair dye and makeup can change the observations. Representative real-device and styling validation remain necessary before claiming reliable appearance classification.

The selfie, its metadata, sampled pixels, patch coordinates and measured contrast/hue are never written to IndexedDB or backups. The saved object contains only version/source, chosen palette name, approved named/hex swatches and approval time. Suggestion use is a separate unchecked opt-in. Export/import round-trips this object; older profiles acquire a null palette default. Clearing it also disables its use. General preference saves preserve the approved palette.

## Recommendation engine v2

The deterministic engine version is now 2; legacy behavior remains unchanged when there is no approved, enabled palette. Only coordinate mode uses it. A small style preference compares known named or hex item colors against approved swatches, for near-face roles (top, one-piece, outer layer, neckwear, headwear, earrings and necklace). Unknown color labels and distant roles receive no palette evidence. Raw personal notes, eye/skin/hair samples and contrast mode do not enter scoring.

Explicit favored/avoided colors and metal preferences take precedence over palette evidence; explicit feedback/pair rules retain their existing scoring/constraint behavior and exclusions remain hard filters. Color matching normalizes case, whitespace, grey/gray and supported named/hex equivalents so changing label spelling cannot evade those color exclusions. The palette's style evidence is limited to 0.5–0.6; it never becomes a hard eligibility rule. Reasons disclose when the approved palette contributed.

## Validation and limits

Pure tests cover median sampling, clipping, nominal Lab black/white, sample counts, dark/pale samples, reference limits, uncertainty, old-profile defaults, strict palette schema, color matching and preference precedence/opt-in/role gating. Production-build browser tests cover keyboard sampling, duplicate patch rejection, retake/cancel, approval/enablement, palette-only persistence, preference preservation, backup restoration and zero wardrobe API calls. Both `/` and `/spare-oom/` are exercised, alongside existing local recovery/cloud workflows.

Synthetic fixtures verify behavior, not classification accuracy. Real iPhone/Safari photo selection, touch sampling, HEIC conversion workflow and varied real lighting/complexions have not yet been verified. The feature remains useful without a backend and adds no inference service bill.
