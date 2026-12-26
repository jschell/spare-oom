# Separate GitHub repository: hosting and data assessment

Date: 2026-12-25. Status: assessed; no additional repository or publishing destination selected or created. This evaluates the user-requested option rather than assuming GitHub must replace the private backend.

## Finding

GitHub can host versioned files and serve a public static app. A private repository can technically hold small application JSON through authenticated APIs. Those are different options with different privacy and concurrency properties. For Spare Oom, retain D1 as the private record authority and private R2 for media. Use GitHub for source and, if independently useful, public reference data. Do not create another repository merely to move a few small JSON registries out of an already free static bundle.

| Content/use                                                                                           | Separate repository fit                                                        | Current decision                                                                                                                  |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Source, documentation, schemas and small category/slot/color registries                               | Strong version-control fit                                                     | Existing public `spare-oom` repository is sufficient                                                                              |
| Independently released public reference JSON, generic styling guidance or licensed synthetic examples | Useful if it needs its own review/release cycle                                | Optional public reference-data repository, not required for MVP                                                                   |
| Public static app shell through GitHub Pages                                                          | Technically suitable static hosting                                            | Alternative to evaluate; Cloudflare Static Assets stays the default because it is already free and same-origin                    |
| Live private item details, logs, preferences and feedback as JSON                                     | Technically possible in a private repository behind a backend                  | Not selected as the application database; evaluate only if the user prefers a Git-backed product model after a separate prototype |
| Private photos and generated thumbnails committed to Git                                              | Poor default for binary churn, history, privacy deletion and service workloads | Keep private R2                                                                                                                   |
| Private data published through ordinary GitHub Pages                                                  | Incompatible with the default privacy model                                    | Do not publish wardrobe records, photos or appearance profiles in Pages output                                                    |
| Encrypted periodic exports in a private repository                                                    | Possible optional secondary backup                                             | Requires a separate retention/key/recovery decision; not the sole backup or a replacement for verified restore                    |
| Git LFS, Releases or Actions artifacts as primary application media storage                           | Different limits, billing and lifecycle from ordinary Git                      | Not a free-storage assumption or the selected media backend                                                                       |

## Public reference-data repository

Examples include category labels, the slot-capacity registry, capture guidance, a generic color vocabulary and synthetic sample-collection metadata. No user history, photos, account identifiers, personal coloring notes, private storage labels, consent records or deployment secrets belong there.

If a separate repository becomes useful:

- Publish a versioned schema and immutable release/commit reference; pin the client and server to compatible versions.
- Prefer bundling reviewed JSON at build time. Runtime fetches add a dependency, cross-origin requests and cache/update behavior without automatically saving money.
- Validate schema, bounded size and allowed fields; render values as text. A downloaded registry cannot grant identity/ownership privileges or bypass hard validation.
- Keep licensing/provenance for any model files, example images or other third-party material. No model or image dataset is selected here.
- Define an independent release owner and compatibility process before splitting the repository. Small files can remain in the existing repo.

This is the most appropriate GitHub-based data split, but its financial benefit is small because the same public files can already be served as free Cloudflare Static Assets.

## GitHub Pages frontend

Pages can publish the HTML/CSS/JavaScript shell from the existing repository, a deployment branch/workflow or a separate frontend repository. A new repository is not technically required. GitHub Free supports Pages from public repositories. Ordinary Pages output is public even when the source repository is private on a plan that allows private-source publishing; Enterprise private publishing is a separate feature and is not assumed available.

A private JSON source file must never be copied into a public Pages build. Putting Cloudflare Access in front of a custom hostname does not make a separately reachable public `github.io` origin private. A public, data-free shell can still be a valid product choice because private data remains behind the API.

The current client calls relative `/api/v1` URLs. Moving its shell to Pages is therefore not a configuration-only deployment change. It needs an explicit API origin and a tested managed sign-in flow, credentialed CORS with a narrow allowlist, CSRF/Origin handling, and Safari/PWA cookie/redirect validation. A same-site pair of custom subdomains can reduce cross-site-cookie difficulties but does not eliminate cross-origin handling. A public `github.io` shell and a separately hosted Access API must not be assumed to behave like the current same-origin app.

The change must also preserve CSP and related headers. Direct static hosting can bypass the Worker that currently adds them. Review Pages header controls and the chosen front-door configuration before selecting it; do not silently remove protections.

GitHub documents a 1 GB published-site limit, a soft 100 GB/month bandwidth limit and a 10-minute deployment timeout. It also restricts commercial SaaS/transaction uses; this assessment concerns the present private family-use scope. Any later commercial change needs a fresh platform-policy review. Pages does not provide the private authenticated record/media API.

Conclusion: Pages is viable for a public shell, but it does not remove the backend bill or photo-normalization requirement. It adds authentication/deployment integration compared with the existing free same-origin static hosting. Keep it as an alternative rather than the default free-cost optimization.

## Private repository as the live JSON database

This is technically possible, especially for a small personal tool with infrequent edits. Git history provides an audit trail, readable JSON is portable, and a single Git commit can represent a multi-file snapshot. GitHub is not categorically incapable of this use. The question is whether implementing it improves this family app compared with an already free-capable D1 database.

A credible design would require:

1. A private repository with no Pages publication and minimal collaborator access. Repository readers can see its files/history; per-user folders do not supply application-level isolation.
2. A server-side GitHub App or narrowly scoped repository credential. Do not embed a PAT, installation token or other shared repository credential in the browser. Existing verified Access identity and ownership checks still apply.
3. Expected-head or current-blob concurrency checks, conflict retries and an atomic publication point. Concurrent Contents API mutations can conflict; independent file updates are not a database transaction. Preserve the logical entity + receipt + journal commit boundary, date uniqueness, reference validation, deletion behavior and request replay.
4. A bounded record layout: one whole-household JSON file creates shared conflicts and large rewrites; per-user/per-record files introduce indexing, cross-file transactions and reconciliation work. A separate branch per user also needs an explicit reference/transaction model.
5. Conditional reads/caching, rate-limit handling, outage behavior, reconciliation and credentials/key lifecycle. GitHub commonly provides 5,000 authenticated REST requests/hour, with additional secondary limits. That may be ample for small metadata traffic; photo grids/imports and API amplification still require measurement. Rate limits are a constraint, not proof this household would exceed them.
6. A retention design that accounts for Git history and clones. Deleting the latest file is not equivalent to removing old private bytes from historical commits. The PRD's deletion/redaction and maximum backup-retention rules cannot be preserved merely by deleting a path.
7. A proof that it actually reduces total cost. It retains the Worker/auth layer, adds another service credential and removes a mature transactional/querying store that is likely within D1's included usage.

Before adopting it, build an isolated synthetic-data prototype covering two-account isolation, concurrent daily-log changes, lost-response replay after a newer edit, multi-file failure, delete/edit conflicts, history cleanup and recovery. Measure API calls/latency and compare engineering/operations with D1. No prototype, token, migration or real-data transfer is authorized by this assessment itself.

Conclusion: retain it as an explicitly evaluated alternative, not the selected live store. The disadvantages are architecture and maintenance trade-offs, not a claim that legitimate small JSON integrations are forbidden.

## Photos, repository growth and deletion

GitHub currently recommends keeping ordinary Git repositories' compressed on-disk size within 10 GB and programmatically generated files in object storage. A separate Pages source repository has a smaller recommended size, and a published Pages site has its own 1 GB limit. These are different limits, not an entitlement to use Git as an unlimited private image service.

Illustrative scale: six users with 1,000 items and two 1 MB source photos each already have about 12 GB of current source bytes before thumbnails, edits or history. This is not a prediction of Git's compressed size; it shows why a photo-heavy store needs its own capacity model. Replacing compressed images can add historical binary versions even after the visible collection shrinks. Git LFS and Release assets have separate operational/billing properties and are not assumed to make it free.

Keep private sources/variants in R2 with explicit quotas, cleanup and deletion accounting. Revisit only if a measured alternative preserves privacy, fidelity and recovery with lower total effort.

## Optional backup use

A private repository could receive a small encrypted metadata export periodically. It would still need owner-controlled keys outside GitHub, least-privilege upload credentials, bounded versions, current-schema restore tests and correct deletion-ledger filtering. Git history retention makes the existing 30-day deleted-byte backup requirement difficult; no exception is adopted here. Plaintext personal data in a public repository is excluded.

Git history is neither an independent complete photo backup nor evidence of a successful restore. Do not substitute repository versioning for the PRD's empty-account data-plus-photo recovery drill. Prefer the existing bounded export design and a deliberately selected private backup destination before adding another backend.

## Sources checked 2026-12-25

- Pages availability and public publication: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- Enterprise private publishing exception: https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites
- Pages limits and scope restrictions: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Repository size/activity guidance: https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits
- Contents API, conditional file updates and concurrency: https://docs.github.com/en/rest/repos/contents
- Authenticated API rate limits: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- Removing historical private data: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
- Free Static Assets comparison: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/

Platform limits above are documentation facts. Suitability, cost/maintenance comparisons and proposed integration requirements are architectural judgments for this project. No new storage backend has been implemented or proven by this document.
