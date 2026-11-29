# Photo Storage and Processing

Status: JPEG format and technical direction accepted; fidelity and retention pending. See the [index](README.md), [architecture](../architecture.md), and [publishing](publishing.md).

## Requirements and technical defaults

- **MED-01:** Plan for approximately 150 members submitting JPEGs, at most four per monthly competition. Eleven months yield up to 6,600 submissions per year.
- **MED-02:** Store files in private S3-compatible object storage, initially R2 Standard. PostgreSQL stores ownership, event/division association, object keys, dimensions, content size, and processing state.
- **MED-03:** Preserve submitted JPEGs separately from generated display versions. Authorize access on the server and provide time-limited access for private judging. Only explicitly published versions may be publicly accessible.
- **MED-04:** Validate actual decodable JPEG content and enforce byte/pixel limits once approved; do not trust filenames or browser MIME declarations. Make a submission eligible only after upload and validation succeed. Clean up abandoned uploads without deleting legitimate submissions.
- **MED-05:** Generate reusable public derivatives during ingestion or publication to avoid repeated processing on every page view. Separate image-processing work from vote recording so uploads cannot block judging.
- **MED-06:** Apply EVT-05 through EVT-08 from [competitions](competitions.md): complete transfer before the event start cutoff, verify trustworthy completion evidence, and exclude entries from judging until validation succeeds. An earlier upload authorization does not waive the cutoff; validation may finish afterward for timely files.
- **MED-07:** Judge-facing media must not expose original filenames or photographer-identifying metadata, following JDG-10 in [judging](judging.md). Preserve submitted originals privately; anonymity requirements do not approve changes to image pixels or color fidelity.

## Capacity and cost assumptions

At an assumed average 8 MB per file, original submissions add approximately 52.8 GB annually; allowing derivatives gives an illustrative 60 GB/year. This is sizing, not a submission limit or measured average.

At the R2 Standard rates checked during planning, 10 GB-month is included and additional storage is USD 0.015/GB-month: approximately USD 0.75/month at 60 GB stored. Included operations and free egress do not make all operations or other services free. Stored history accumulates. Verify current [R2 pricing](https://developers.cloudflare.com/r2/pricing/) before purchasing; this excludes hosting, PostgreSQL, backups, email, and processing.

## Acceptance scenarios

- A renamed non-JPEG is rejected and does not become an eligible entry.
- Unauthorized users cannot fetch unpublished photos by guessing identifiers.
- Processing failure is visible and recoverable without corrupting the entry limit or losing a valid original.
- Reprocessing derivatives does not alter the submitted source or scoring history.
- A file received before the cutoff may complete processing afterward but remains unavailable for judging until validated. A file received at or after the cutoff never becomes eligible through later processing.
- Judge-facing media responses and URLs do not reveal original filenames or photographer-identifying metadata.

## Open decisions

- Maximum file size, dimensions, judging resolution, zoom, ICC/color-profile treatment, EXIF orientation, and public/member metadata policies. Judge-facing anonymity is confirmed in JDG-10. Do not silently change photographic fidelity for judging.
- Retention of originals and losing entries, deletion requests, publication permissions, backup copies, recovery objectives, and restore validation.
- Measured storage/request budgets and alerts. Budget notifications are not assumed to be hard spending caps.
