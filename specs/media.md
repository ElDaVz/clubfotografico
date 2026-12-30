# Photo Storage and Processing

Status: private JPEG submissions and full-resolution judging derivatives implemented; retention implemented. See the [index](README.md), [architecture](../architecture.md), and [publishing](publishing.md).

## Requirements and technical defaults

- **MED-01:** Plan for approximately 150 members submitting JPEGs, at most four per monthly competition. Eleven months yield up to 6,600 submissions per year.
- **MED-02:** Store files in private S3-compatible object storage, initially R2 Standard. PostgreSQL stores ownership, event/division association, object keys, dimensions, content size, and processing state.
- **MED-03:** Preserve submitted JPEGs separately from generated display versions. Authorize access on the server and provide time-limited access for private judging. Only explicitly published versions may be publicly accessible.
- **MED-04:** Validate actual decodable JPEG content and enforce byte/pixel limits once approved; do not trust filenames or browser MIME declarations. Make a submission eligible only after upload and validation succeed. Clean up abandoned uploads without deleting legitimate submissions.
- **MED-05:** Generate reusable public derivatives during ingestion or publication to avoid repeated processing on every page view. Separate image-processing work from vote recording so uploads cannot block judging.
- **MED-06:** Apply EVT-05 through EVT-08 from [competitions](competitions.md): complete transfer before the event start cutoff, verify trustworthy completion evidence, and exclude entries from judging until validation succeeds. An earlier upload authorization does not waive the cutoff; validation may finish afterward for timely files.
- **MED-07:** Judge-facing media must not expose original filenames or photographer-identifying metadata, following JDG-10 in [judging](judging.md). Preserve submitted originals privately; anonymity requirements do not approve changes to image pixels or color fidelity.

## Private submission milestone

- **MED-08:** Accept JPEGs up to 35,000,000 bytes and 100,000,000 pixels. Fully decode before accepting. Preserve original bytes; create a private, uncropped preview, at most 2,048 pixels on its long edge, without enlargement, oriented for display, converted to sRGB, and stripped of metadata. These previews are not approved judging assets. Also keep a light copy of at most 1,200 pixels for pages; enlarging a photograph opens the preview.
- **MED-09:** Use private S3-compatible storage with a pinned local SeaweedFS service; R2 provisioning is deferred. Server-mediated bounded transfers use unique keys and trusted storage completion. Storage credentials never reach the browser. Missing configuration produces an explicit unavailable state.
- **MED-10:** A durable PostgreSQL queue processes one image at a time, recovers interrupted work, and retries storage failures. Withdrawn, rejected, abandoned, and superseded files are cleaned up with durable retries; audit metadata remains. Never remove an accepted original before a replacement succeeds.
- **MED-11:** Access to originals and previews is restricted to the active owner and administrators, with no public caching. Exact SHA-256 duplicates are rejected within the same owner's active submissions for one event. Cross-month reuse and visual similarity are not policed.

## Guided judging images

- **MED-12:** Judging uses a separate private full-resolution derivative, auto-oriented, uncropped, converted to sRGB, stripped of identifying metadata and encoded at JPEG quality 95. Preserve original bytes. Judges retain native browser pinch zoom where supported, with no Ampliar/Ver foto completa buttons or custom zoom gestures. Administration and projection retain their existing zoom controls. Generate through the durable single-image worker, including existing accepted originals; failed preparation blocks judging readiness and retries. Extend cleanup to the judging derivative.
- **MED-15:** Judging derivatives are temporary: the worker removes them one day after the event finishes judging, keeping the original and preview. Podium downloads use the originals, so this removal does not affect them. Preparing the annual jornada recreates its finalists' derivatives from their originals, and judging cannot start until all are ready. Event banners never receive one.
- **MED-16:** The site is not a storage service. Publishing results starts a 90-day period after which the worker removes the originals; previews remain. Annual finalists (places one to three of each division and Foto del mes) keep their originals until 90 days after the annual results are published, because the gala judges them again. Publishing again never extends a date, and an original is never removed without a stored preview. Administrators keep the club's copy through the [ZIP download](publishing.md#administrator-gallery-export), which falls back to previews afterwards.

## Capacity and cost assumptions

At an assumed average 8 MB per file, original submissions add approximately 52.8 GB annually; the previous preview-only estimate was 60 GB/year including derivatives. Full-resolution judging derivatives under MED-12 add another temporary JPEG per accepted photo, removed under MED-15; measure actual derivative sizes. This is sizing, not a submission limit or measured average. At the approved 35 MB limit, 6,600 originals could instead total 231 GB per year before previews; actual storage depends on submitted sizes.

At the R2 Standard rates checked during planning, 10 GB-month is included and additional storage is USD 0.015/GB-month: approximately USD 0.75/month at 60 GB stored. Included operations and free egress do not make all operations or other services free. Stored history accumulates. Verify current [R2 pricing](https://developers.cloudflare.com/r2/pricing/) before purchasing; this excludes hosting, PostgreSQL, backups, email, and processing.

## Acceptance scenarios

- A renamed non-JPEG is rejected and does not become an eligible entry.
- Unauthorized users cannot fetch unpublished photos by guessing identifiers.
- Processing failure is visible and recoverable without corrupting the entry limit or losing a valid original.
- Reprocessing derivatives does not alter the submitted source or scoring history.
- A file received before the cutoff may complete processing afterward but remains unavailable for judging until validated. A file received at or after the cutoff never becomes eligible through later processing.
- Judge-facing media responses and URLs do not reveal original filenames or photographer-identifying metadata.

## Open decisions

- Public metadata policies and changes to the approved judging treatment in MED-12. Judge-facing anonymity is confirmed in JDG-10.
- Retention for events whose results are never published, deletion requests, publication permissions, backup copies, recovery objectives, and restore validation.
- Measured storage/request budgets and alerts. Budget notifications are not assumed to be hard spending caps.

## Availability and event banners

- **MED-13:** Check authenticated storage and PostgreSQL schema before starting the worker, including an empty queue. Report only allowlisted error categories and codes. Private reads distinguish unavailable storage (503) from missing files (404), without SDK details. Judge image requests retry transient failures at most three times with increasing delays; authorization and missing-file errors are terminal.
- **MED-14:** Event banners use the bounded JPEG transfer/processing queue separately from competing entries. Preserve the accepted banner until its replacement is accepted. Only the sanitized preview of the currently accepted banner of an announced event is public; drafts, pending uploads and originals remain private. Retired banners use durable cleanup. See [event presentation](competitions.md).

Private image rendering also handles invalid image bytes returned with HTTP 200: show an explicit unavailable message and let the user reload to recover. A successful download does not establish browser image readiness for voting; only a successful image load does. Preserve the existing bounded retries for transient transfer errors. See [judge interaction rules](judging.md).
