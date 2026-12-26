> **Implementation update:** The local-only MVP in [ADR 0005](adr/0005-local-only-mvp.md) now implements real device persistence, local JPEG photos, offline loading and export/import. Those features no longer require simulated success states in this build. Cloud sync, remote photo processing and household sharing remain outside the MVP. The formative workflow tasks below still apply; real-iPhone and family-pilot evidence remains pending.

# Workflow mock and MVP validation

Date: 2026-12-25. Status: proposed demo slice and test script; no new mock mode, deployment or photo capability is implemented by this document. The existing local app already has synthetic Alice/Bob fixture identities and real metadata/logging/suggestion workflows.

## Useful mock now

Build a phone-sized, isolated synthetic collection that exercises add item → discover a combination → change one piece → confirm wear → inspect history. Use the existing app and pure recommendation engine where possible instead of a throwaway set of disconnected screens. Seed a small representative collection so the first session starts with useful choices. Keep an equally clear empty-collection reset.

The demo is a usability instrument. It cannot establish that a photo service strips metadata, that Free Workers CPU is sufficient or that iOS persistence is reliable. Keep those separate validation tracks.

## Small fixture pack

- 15–20 synthetic clothes, necklaces, earrings, rings, a watch, shoes and a bag; no real family account data.
- One jewelry-only persona and one clothing/accessory persona, with isolated histories/preferences.
- Enough alternatives to replace one suggestion while two other cards remain stable.
- One archived item, one in laundry/repair, a recurring ring and a hard avoided pair.
- A saved favorite combination, one partial day, one complete day and unknown days. Backdated known wear remains permitted for an owned archived/unavailable item.
- Generic source placeholders or explicitly synthetic sample images with provenance. Do not imply placeholders are cleaned real-camera photos.
- A visible demo label, reset control and a production build boundary that cannot enable fixture identity or bypass authentication.

## Flows to evaluate

| Flow                   | Can be real in the local prototype                                                           | What can be simulated                                                                          | User question / proposed acceptance                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| First use              | Existing name/category entry and category setup, with sample-data seeding added              | First-run greeting / sample collection choice                                                  | Can a jewelry-only user begin without clothing slots?                                                      |
| Add one piece          | Name/category/role, optional tags and rough metadata                                         | Camera/file selection, rotate/crop review, staged upload states until the real pipeline exists | Can the user save metadata without needing polished photos? Target <60 seconds active entry                |
| Discover a combination | Existing deterministic engine, anchors, capacities, pair rules and explicit feedback         | None needed for the actual candidate logic                                                     | Do suggestions use only eligible owned items and explain sparse data honestly?                             |
| Change an accessory    | Existing stable targeted-card behavior                                                       | Optional visual presentation refinements                                                       | Can one card change while the other two and locked pieces stay fixed? Target <20 seconds swap + logging    |
| Record wear            | Existing multi-select, direct-item, repeat, recurring confirmation and partial/complete logs | None for persisted local fixture records                                                       | Does the user see the date and final items before saving? Repeat logging target <10 seconds                |
| Review history         | Existing recorded counts and date list                                                       | Calendar presentation                                                                          | Are complete, partial and unknown days distinguishable, without implying unknown means unworn?             |
| Processing unavailable | Existing metadata-only capability                                                            | Explicit photo quota reached, failed normalization, delayed processing and retry               | Can the user continue text entry/logging with the photo clearly pending?                                   |
| Network/conflict       | Existing revision/idempotency checks and failed-save draft handling                          | Controlled offline, conflict and interrupted-upload states in an isolated adapter              | Are saved, pending and conflicted states understandable? Simulated offline is not released offline support |
| Account privacy        | Existing fixture isolation and session-change clearing                                       | Suspended-tab and expired-session scenarios for presentation                                   | Does switching accounts remove old records, search/drafts and previews?                                    |
| Backup/recovery        | None yet                                                                                     | Export progress/empty-account restore review screens                                           | Can users understand what is included? A mock does not satisfy the required real restore drill             |

## Demo implementation boundary

Prefer a separate local/demo entry with a synthetic-data adapter and deterministic scenario controls. Reuse the real UI components, shared schemas and recommendation engine. Keep fake upload results and simulated sync behavior out of production success paths. No cloud provisioning, real identity fixture, external processing, GitHub data repository or production publication is implied.

A static browser-only demo could later be served as public non-sensitive assets, including an optional GitHub Pages preview. It must have no credentials or family data and must not pretend to be the live private service. If built, document which operations are in memory, reset on refresh, stored locally or simulated. A new repository is optional rather than a prerequisite.

## Short test session

1. Open the empty collection and add a necklace with minimal details.
2. Reset into the sample collection; choose one suggestion and replace only its earrings.
3. Review and log it for the selected date. Repeat a known combination on another valid date.
4. Find the partial day in history and explain what an unknown day means.
5. Record known past wear of the item currently in repair; confirm that it remains excluded from present suggestions.
6. Simulate exhausted photo capacity, failed processing and a lost connection; continue metadata-only work without a false synced/saved claim.
7. Switch to the other fixture account and check that none of the first account's content remains visible.
8. Review the proposed backup/restore screens, explicitly identifying that recovery is still unimplemented.

Record taps, completion time, hesitation, unexpected navigation and wording confusion on an actual phone. Keep pilot notes opt-in and local. Proposed formative gate: test with at least two representative people; resolve repeated task-blocking confusion before extending optional photo enhancement. This is separate from the PRD's later 14-day family pilot.

## MVP boundary

For the first usable service, prioritize private catalog entry, faithful basic photos or an honestly limited metadata-only prototype, saved combinations, actual-wear confirmation/history and deterministic suggestions. An online alpha still requires real backup/restore and the PRD's photo gates. Automated cleanup, personal-color scoring, generative previews, sharing and advanced offline behavior remain later features. Saving infrastructure cost must not expand MVP into every deferred feature.

## Parallel proof tracks

- Workflow: the synthetic interactive demo above, real phone interaction and task timings.
- Free hosting: deployed staging CPU/usage measurements and routing/authorization tests.
- Photos: actual trusted-backend processing, independent metadata inspection and representative source fidelity checks.
- Recovery: real records plus owned-photo export/restore into an empty account.

Each track reports observed evidence independently; a persuasive mock is not a passed runtime, privacy or recovery gate.
