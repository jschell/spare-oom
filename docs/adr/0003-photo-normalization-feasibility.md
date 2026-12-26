# ADR 0003: local trusted-normalization feasibility runner

Date: 2026-12-25. Status: local adapter and synthetic measurements complete; production runtime selection pending real-photo evidence.

The browser's image cleanup cannot be the upload trust boundary. A real server normalization implementation must independently decode, validate dimensions, correct orientation, remove metadata and derive thumbnails before media becomes readable. No photo upload endpoint is enabled by this ADR.

## Free-first follow-up

ADR 0004 now makes $0 recurring infrastructure a measured target with an optional low-cost fallback. This does not select a backend or invalidate the local sharp measurements. Cloudflare's Images binding does not expose `metadata=none`; default or unchanged-source behavior must not be assumed to satisfy complete stripping. A managed/free processor remains a candidate only after the real normalization tests pass. A separately rented service and a mandatory home-lab dependency are not defaults.

## Candidate implementation

`src/imaging/node-normalizer.ts` is a working Node adapter using pinned sharp 0.35.6 with libvips 8.18.8. It is not imported into the Worker or browser. There is no network service, public processor endpoint or external provider fallback. If selected for production it needs an isolated private Node runtime and an authenticated, bounded internal API, executor integration, quotas and publication authorization. Those pieces are not implied complete by this local module.

The adapter accepts only byte-signature JPEG/PNG/WebP, <=15 MiB and <=40 megapixels. It rejects corrupt/unsupported files and animation-control chunks, then checks decoder format/pages/dimensions. HEIC requires conversion on the device for now. It auto-orients, converts to sRGB, re-encodes a normalized WebP source at <=2,048 px without enlarging, caps source bytes at 5 MiB, and generates <=256/640 px thumbnails with their specified byte caps. It strips metadata by decode/re-encode without retaining metadata. Output and thumbnails remain in memory; there is no upload, storage mutation, smoothing or reconstructed content. A too-complex output is rejected for a smaller crop rather than silently claiming success.

Pipeline stages have a 10-second sharp timeout; cancellation is checked before work and before returning, with an abort hook for the source transform. The runner processes one photo at a time with sharp concurrency set to one. This is not yet a globally limited multi-user service or a fully interruptible thumbnail job.

## Actual local results

Run `npm run benchmark:photos` for ten synthetic fixtures. Raw results: `docs/photo-validation/synthetic-normalization.json`. The recorded run on Node v24.24.0 produced ten normalized outputs with absent EXIF/XMP/IPTC/ICC and 256/640 thumbnails. Per-input end-to-end times were 11.08–325.29 ms, median 174.82 ms. Process maximum RSS was 184,072 KiB; it includes fixture generation, loaded native libraries and allocator state, so it is not per-photo peak memory or a deployment request limit. This observation cannot establish a Worker memory budget.

These are simple generated shapes/solid backgrounds with synthetic metadata. They prove API execution and mechanical limits; they do not validate jewelry chains, reflections, graphic lettering, garment textures, real-camera quality or phone latency. Automated tests also cover rejected corrupt/oversized/animated/unsupported inputs, orientation, alpha preservation, no upscaling and cancellation before processing.

## License/runtime inventory

| Component                    | Observed version | Package license declaration                   | Consequence                                                                      |
| ---------------------------- | ---------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| sharp                        | 0.35.6           | Apache-2.0                                    | Candidate native Node adapter; retain license/notices on distribution            |
| @img/sharp-libvips-linux-x64 | 1.3.5            | LGPL-3.0-or-later                             | Native bundle needs its exact license/notices reviewed for the chosen deployment |
| libvips runtime              | 8.18.8           | Included within the above binary distribution | Inventory all bundled codecs/notices before deploying a processing image         |

Package versions/licenses are taken from installed packages; check the lockfile and actual deployment platform rather than assuming Linux binaries apply to macOS. No model or segmentation license is selected.

## Required next evidence

1. Process at least ten consented representative real iPhone files locally, including orientation, JPEG/PNG, unsupported HEIC fallback, large dimensions, reflective jewelry and graphic clothing; retain private source files outside the public repo. `npm run benchmark:photos -- /path/to/photo.jpg ...` prints numbered summaries without filenames and never transmits or copies inputs.
2. Add detailed peak-memory/request-limit measurements and corrupted/large real inputs; measure a candidate private runtime under sequential and multi-user limits. Verify color fidelity and metadata removal independently.
3. Build capture/rotate/crop/manual exposure and source comparison in the browser, then validate Safari and installed PWA on the actual iPhone SE. Benchmark native operations and later Wasm/WebGPU only for supported equivalent tasks.
4. Choose and configure the trusted production runtime, private media/quotas/jobs and failure cleanup. Enable uploads only after these gates pass. The current app remains usable without photos.

Cloudflare Images raw-byte bindings are another platform-native candidate to evaluate, not silently provisioned here: https://developers.cloudflare.com/images/optimization/binding/ . The local sharp runner supplies reproducible evidence without making external image calls or selecting a paid service implicitly.
