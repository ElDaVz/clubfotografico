# Judging and Round Ranking

Status: guided division judging and the separate Foto del mes deliberation implemented; publication, annual gala events and result corrections remain separate milestones. See the [index](README.md), [competitions](competitions.md), [awards](awards.md), and [standings](standings.md).

## Scores and rounds

- **JDG-01:** Ordinarily three invited judges score photos from their phones. Each assigned judge gives each active photo a score from 1 through 5; a photo scored 5 by each of three judges totals 15. Scores are integers only.
- **JDG-02:** Each round has independent scores. Advancing photos begin the next round unscored. Retain all prior scores; they neither accumulate nor protect a photo from elimination.
- **JDG-03:** The administrator starts every round. In ordinary elimination rounds, sum the current round's assigned judge scores per photo and calculate the median of those totals. For an even count, average the two middle totals; for an odd count, use the middle total. Every photo at or above the median advances, including all photos tied at the cutoff. Do not force exactly half to advance or create a tie round for the median boundary. This supersedes discretionary advance counts; there is no fixed total number of rounds.
- **JDG-04:** Finalizing a round requires every assigned judge to score every active photo. Rounds have no timer or stop control. The administrator initiates the top-five stage and explicitly starts the final round under JDG-13 and JDG-14; the guided controls follow JDG-17.
- **JDG-05:** During voting, judges see only their own score. Administrators see progress and totals. Once everyone confirms and the administrator reveals, all three scores become visible anonymously on phones and projection under JDG-17. Closed-round history remains administrator-only.

## Placement and ties

- **JDG-06:** A photo reaching a later main round ranks above photos eliminated earlier. Within an eliminated group, that round's totals establish order. Award first through fifth through the explicit placement sequence in JDG-13 and JDG-14, rather than treating a median tie as a placement tiebreaker.
- **JDG-07:** Ties affecting entry into the top five or awarded places require a dedicated scoring round among only the relevant tied photos. Median-cutoff ties instead advance together under JDG-03. Prior scores do not break the tie. A repeated tie remains unresolved until another tie round resolves it; administrators cannot silently pick a winner.
- **JDG-08:** Tie rounds resolve only the relevant tied group or boundary; they must not promote those photos above otherwise higher-ranked photos merely because they played an extra round.
- **JDG-09:** Store raw scores, assigned judges, round participants, advancement decisions, tie resolution, and administrator actions. The same recorded inputs and rule version must reproduce the same results. Do not use random ordering, upload times, or database IDs as hidden sporting tiebreakers.

- **JDG-13:** The administrator explicitly initiates top-five selection rather than applying another median elimination that could discard needed finalists. Use current-round totals to select the five highest-scoring photos; resolve a tie crossing fifth place before advancement. Photos already above that tied group keep their positions. This stage is distinct from median elimination. Block median progression when it would leave fewer than five finalists; the administrator must explicitly select the top-five stage instead.
- **JDG-14:** Once five photos remain, establish fifth place from that stage's lowest score and remove that photo. The remaining four start a fresh scoring round to establish fourth; the remaining three start another fresh round to establish third. The remaining two start a fresh final to determine first and second. Resolve a tie affecting the position being assigned before continuing. Do not halve these placement groups. A final must contain at least two photos.
- **JDG-15:** If all totals in a median elimination round are equal, repeat scoring with all those photos in a new administrator-started round; do not silently eliminate anyone. Each repeat or dedicated tie round has fresh scores and preserved history under JDG-02 and JDG-09. There is no automatic retry limit or administrator-selected winner.

## Anonymous presentation and definitive votes

- **JDG-10:** Judges see an anonymous entry ID and the photo, not the photographer's identity. Do not expose member names, original filenames, or identifying metadata through judge-facing screens, responses, or media delivery. Keep the submitted original private and separately preserved under [MED](media.md). Decisions about photographer-identifying content embedded in the image itself remain open.
- **JDG-11:** Save each score individually with visible confirmation only after server acknowledgment. The judge reviews score and optional comment in a confirmation dialog. Once confirmed, both are immutable, including while the round remains open. Retries return the accepted vote without duplicating it. Other judges’ scores remain hidden until the explicit reveal under JDG-05.
- **JDG-12:** Enforce score authorization and round closure on the server. Once a round closes, reject new scores even from a stale screen. Serialize vote confirmations and closure so the finalized results consistently reflect accepted votes. Reopening or correcting a closed round requires a separately approved procedure.

## Acceptance scenarios

- Totals of 15, 13, 10, 10, 10, 10, 7, 6, and 4 have median 10: six photos advance, including every photo tied at 10.
- Totals of 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, and 3 have median 9.5: the six photos scoring at least 10 advance; do not round the median.
- Every photo scoring 10 causes a new scoring round with the same photos and no carried-over scores.
- Top-five selection with totals 15, 14, 13, 12, 10, and 10 requires a tie round between only the last two for one remaining place. The first four are unaffected.
- Five finalists score 15, 14, 12, 9, and 6: the photo scoring 6 places fifth. Fresh four-photo totals establish fourth, fresh three-photo totals establish third, and a fresh two-photo final establishes first and second.
- A tie for the lowest score during a placement stage blocks that placement until a dedicated tie round resolves it; it does not reset unrelated photos' positions.
- A tie between third and fourth requires resolution because different league points are awarded.
- Incomplete voting prevents closure; duplicate vote requests cannot create duplicate judge/photo/round records.
- A judge-facing response and photo delivery reveal neither photographer names nor original filenames or identifying metadata, even when those exist in the administrator's source data.
- Attempting to change a confirmed score or comment fails; retrying the same vote returns the original acknowledgment.
- A failed or unacknowledged score save does not display success. Another judge cannot change that score through a forged request.
- A vote arriving after closure is rejected; concurrent voting and advancement cannot produce contradictory results.

## Guided event milestone

- **JDG-16:** Administrators maintain invited judges (first/last name), assign exactly three before starting, and issue a unique random event-scoped code per judge. All three must have entered before starting and evaluate all divisions. Assignment names are event snapshots; catalog edits apply to future assignments. No member account/profile is created. Deleting a used judge archives their identity. Code regeneration revokes old sessions; finishing event judging revokes all judge access. Reconnection preserves votes.
- **JDG-17:** The administrator selects one division at a time and starts each round. Phones follow the projected photo. Advancing is blocked until all three confirm. First advance reveals all anonymous score bubbles; second advance shows the next photo, or closes the round and shows its private summary. No timer, stop, or automatic round starts. Buttons, right arrow and Enter provide equivalent guarded controls.
- **JDG-18:** Projection uses a revocable, view-only capability. It and judge responses omit authors, titles, source filenames, technical metadata and other judges’ score-to-identity mappings. Bubble positions do not identify judges. The administrator retains private progress and totals.
- **JDG-19:** Score (integer 1–5) and optional comment are confirmed atomically and permanently. Comments are private to administrators until real results publication; authors then see their own photos' comments anonymously. Publication itself is a separate milestone; this feature does not expose comments to members prematurely.
- **JDG-20:** Two to four entries use the successive-placement sequence for available places. A single eligible photo takes first after administrator confirmation; zero entries produce no winner. Historical judge/entry/media snapshots are preserved. No replacement judge, abstention, or confirmed-vote correction is introduced.
- **JDG-21:** Start only after submission cutoff, all pending uploads resolve, and private full-resolution judging derivatives are ready. Snapshot and record the presentation order independently of sporting ranking. A round's closure and decisions use recorded immutable votes and rule version. Top-five selection uses the completed round's scores, not an extra selection vote.

## Session and presentation corrections

- **JDG-22:** Bind each judge page to an explicit assignment context and a separate encrypted HttpOnly cookie for that assignment. Signing in another judge in the same browser must not change existing tabs. Server-side page, state, media and vote authorization require the matching signed assignment identity, version and event. Display the current judge's own name on their page and vote review. Logout removes only that assignment's cookie. Legacy shared-cookie pages require fresh login; preserve historical votes and code regeneration/finalization revocation.
- **JDG-23:** Provide one **Abrir proyección** button in event controls. Open/focus a separate anonymous window and manage its scoped credential internally; remove the manual generation/copy/revocation UI. Reuse the owned open window when possible, report blocked windows and authorization failures, and revoke projection at event finalization. Never put credentials in administrator text fields.
- **JDG-24:** The judge workspace displays exactly one current photograph and at most one ballot. Advancing replaces that photograph and resets the ballot for the new round/entry; polling and score reveal preserve the current ballot and its definitive acknowledgment. Previous photographs or ballots must not accumulate. Use distinct component identities and verify consecutive-photo transitions without React duplicate-key errors.
- **JDG-25:** Administrators see the submitted title and an event-unique stable code stored in the judging snapshot. Backfill existing snapshots without changing their order, votes or placements. Judges and projection receive neither title nor code, including image alternative text. Internal entry UUIDs remain authorization identifiers, not display codes. The photographer, source metadata and private comments remain hidden from projection.
- **JDG-26:** Projection is a control-free full-window exhibition: uncropped photo and a right status rail with division, round, confirmed-vote count, anonymous scores only after reveal, and round progress. Progress counts revealed photos, capped at 99% until manual closure, then 100%. Closure displays all round photos ordered by total with equal totals preserved, twelve per page. Only administrators change the projected page with reviewed revision and round ID. Display advancement/placements only from confirmed decisions. Starting another round/division resets the page; no automatic next round. Projection may fetch only the current image during voting or the displayed page's photos of the latest closed/decided round. Judges retain current-image-only access. Finishing revokes access.
- **JDG-27:** Judge acknowledgment appears only after a successful vote response: check, confirmed score and distinct waiting states for other judges, administrator reveal and next photo. Polling must preserve selected score/comment and not replay animations. The workspace contains only the current photo and ballot/status. Projection transitions and score reveal respect reduced motion; no audio or reactions are included.

## Open decisions

- Replacement judges, abstentions/conflicts of interest and correction/reopening procedures remain deferred; do not silently bypass required votes.
- Photographer-identifying content embedded in image pixels is not automatically removed.
- Annual gala judging procedures remain separate. Monthly deliberation is defined in [AWD-06](awards.md), not the division scoring rules.

- **JDG-28:** Finishing all divisions leaves the existing panel/projection available for Foto del mes under [AWD-06](awards.md). Final event completion requires the explicitly confirmed monthly winner whenever any photos participated, using the one to four valid division winners; empty divisions do not block monthly deliberation. Events with no participating photos finish without a monthly award. Finalization atomically records participation/placement points and the monthly bonus under [PTS-08](standings.md) and revokes access. Failure leaves judging unfinalized and retryable; it never publishes results. Unofficial events finalize without league posting or official monthly selection.

## Client synchronization after administrative changes

Keep administrative actions disabled until a successful mutation has been followed by a fresh judging snapshot. An in-flight poll begun before the mutation cannot satisfy that refresh: await it and then read again. The internal refresh operation is awaitable; reads remain serialized, and unmounted/event-changed readers do not update the current view. Connection errors keep administrative mutations disabled until polling recovers, without automatically retrying writes or regenerating projection credentials. Preserve server revision checks and stale-view rejection. See the [application boundaries](../architecture.md).
