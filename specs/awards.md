# Monthly and Annual Awards

Status: private Foto del mes deliberation implemented; annual gala competitions remain planned. See the [index](README.md), [judging](judging.md), and [standings](standings.md).

## Confirmed requirements

- **AWD-01:** Each division's first-place photo enters foto del mes. The winner receives the additional five league points defined in PTS-04.
- **AWD-02:** Each of the eleven jornadas contributes its Foto del mes winner to Master Shot at the season’s gala, independently of actual encounter dates. Master Shot has one combined field regardless of color or B&W: eleven entrants when all months produce a winner.
- **AWD-03:** Each jornada’s first-, second-, and third-place photos in all four divisions qualify for annual consideration. Remove that month's foto del mes winner from this pool: it enters Master Shot exclusively.
- **AWD-04:** The remaining photos enter foto del año, separated into B&W and color. With twelve qualifying division photos per month, eleven remain each month: `3 × 4 × 11 − 11 = 121` annual entrants. These are photo entries, not necessarily distinct photographers.
- **AWD-05:** Eligibility derives from finalized results and the recorded photographic category, not a manually maintained duplicate gallery.
- **AWD-06:** Foto del mes uses deliberation, not scored judging: the same three event judges discuss the one to four division-winning photos immediately after division completion. It awards only first place. Administration opens **Foto del mes** alongside the division buttons, presents an anonymous candidate carousel, and can inspect each full-composition photo on the synchronized projection. Judge screens permit private candidate browsing/inspection without ballots. The administrator explicitly confirms the judges' agreed choice; record the candidate snapshot, method version, winner, actor and database time. No rounds, votes, totals or second–fourth places are created. This supersedes the earlier approval to reuse scored division judging for Foto del mes.

- **AWD-07:** Only league jornadas under [EVT-26](competitions.md) contribute league participation/placement points and monthly/annual qualification. Independent encounters retain results without league points or qualification. Finalizing league judging posts participation/placement points and the confirmed Foto del mes winner’s five-point bonus atomically under PTS-08. Creating or announcing a jornada does not post points or publish results.

Foto del mes opens only in an active league jornada after all four divisions finish. Each nonempty division must have exactly one valid first-place photo; empty divisions contribute no candidate and do not block selection. Deliberate among the one to four actual winners. A single candidate still requires explicit administrator confirmation. If no photos participated, finish without a monthly award or bonus. Missing, duplicate or mismatched first places in participating divisions block selection and finalization. Keep the same assignments and projection alive until final event completion; require a confirmed monthly winner whenever photos participated. Previously finalized events are not reopened or given winners by migration. Once confirmed, selection is definitive; correction/reopening remains deferred.

Master Shot awards one first place across color and B&W. Foto del año awards one first place in color and one in B&W; no additional places. Their gala presentation deserves a distinct, separately reviewed experience rather than copying the monthly carousel or division screens. Annual judging retains the confirmed anonymous integer 1–5 scores, definitive vote/comment confirmation, fresh scores per round, complete-panel voting, manual reveal/advance and dedicated tie rounds. Its judge assignments and precise winner-only elimination sequence still need agreement before implementation.

## Acceptance scenarios

- A monthly winner appears in Master Shot and is excluded from both foto del año categories.
- The other three division winners and all eight second-/third-place photos remain eligible for foto del año for that month.
- A complete eleven-jornada season produces eleven Master Shot entries and 121 foto del año entries.
- An incomplete season produces only actual eligible entries; never invent missing photos to reach the expected counts.
- One to four recorded winners unlock Foto del mes after every division finishes; starting it creates no round or votes. Carousel/inspection changes survive refresh and update projection without exposing names, titles or source metadata.
- Concurrent or stale winner confirmations cannot select two winners. Finalization failure rolls back all league posting; retrying cannot duplicate the five-point bonus.

## Open decisions

- Annual judge assignment, precise scoring/elimination/tie procedure and gala interaction/presentation. First-place-only awards and separate color/B&W Foto del año fields are confirmed.
- Withdrawal/disqualification, missing months, and annual eligibility recalculation after result corrections.
- Which photo version is used at the gala, annual scheduling, and whether annual results affect league points.

## Annual jornada implementation

Each season supports one annual jornada (`events.kind = 'annual'`, `month = 12`, `official = false`) visible in `/admin/eventos` and `/eventos`. Creation, announcement and judging start require all eleven league jornadas of that season to be finalized (`judging_events.state = 'finished'`). Manual member or administrator photo uploads are blocked in both UI and API. Qualified photos derive automatically from finalized results:

- **Master Shot** (`master_shot`): the monthly winners (`monthly_awards.winner_id`) across the eleven jornadas, combining Color and B&W.
- **Foto del año · Color** (`annual_color`) and **Foto del año · Blanco y negro** (`annual_bw`): first through third places across divisions Master, A, B and C, excluding monthly winners, split by the recorded division category.

Members see event information and only their own qualified photos in `/eventos/[id]`, without upload controls. Annual judging reuses the guided judging workspace, three-judge panel, anonymous voting and projection for the three annual competitions, using winner-only selection (`top-one`) with dedicated tie rounds and without posting league points or monthly bonuses.

Migration `0014_annual_publications` adds `annual_publications` to persist immutable per-season annual snapshots published through `/admin/eventos/[id]/publicacion`. Unlike monthly publications (which replace the active collection), annual publications accumulate chronologically in `/fotos-del-ano` alongside the curated 2018–2026 static archive, replacing only a matching season year. Published images stream through `/api/publicaciones/anual/[id]/fotos/[entryId]`, preserving natural horizontal/vertical aspect ratios, photo specifications, titles, authors and the color-derived backdrop for color winners.

Migration `0013_annual_jornada` adds `events.kind`, its unique-per-season partial index for `annual`, and widens `judging_events.active_division` and `judging_rounds.division` to checked text columns so existing division rows are preserved unchanged.

## Partial monthly fields

Migration `0011_monthly_partial_fields` expands the candidate constraint to one through four without changing existing awards, winners or points. New deliberations record `deliberation-v2`; previous records retain their version. Install the application and migration together: older application code assumes four candidates and cannot present new partial fields correctly. Do not reopen previously finalized events or assign retroactive monthly winners. See [judging finalization](judging.md).

## Public annual archive presentation

`/fotos-del-ano` is the public archive presentation for the three separate awards: Foto del año · Color, Foto del año · Blanco y negro and Master Shot. Each future published winner belongs to a season and award; annual winners are retained across seasons independently of monthly-gallery replacement. This UI does not select winners, qualify entrants or publish annual results. Annual judging and its publication boundary remain pending under the open decisions above.

Ordinary production shows empty states until a real annual publication source exists. Development and explicitly enabled stable demos reuse allowlisted club photographs with visibly simulated seasons, titles and credits; Master Shot starts empty and can display examples through a demonstration-only control. Query parameters never enable fixtures in ordinary production. No historical mockup names, simulated awards or advertised start dates become official records. See the [annual presentation rules](publishing.md#annual-archive-presentation).
