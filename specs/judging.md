# Judging and Round Ranking

Status: median advancement, staged placements, anonymous presentation, and score revision rules confirmed; operational details pending. See the [index](README.md), [competitions](competitions.md), and [standings](standings.md).

## Scores and rounds

- **JDG-01:** Ordinarily three invited judges score photos from their phones. Each assigned judge gives each active photo a score from 1 through 5; a photo scored 5 by each of three judges totals 15. Whether fractional scores are permitted remains open.
- **JDG-02:** Each round has independent scores. Advancing photos begin the next round unscored. Retain all prior scores; they neither accumulate nor protect a photo from elimination.
- **JDG-03:** The administrator starts every round. In ordinary elimination rounds, sum the current round's assigned judge scores per photo and calculate the median of those totals. For an even count, average the two middle totals; for an odd count, use the middle total. Every photo at or above the median advances, including all photos tied at the cutoff. Do not force exactly half to advance or create a tie round for the median boundary. This supersedes discretionary advance counts; there is no fixed total number of rounds.
- **JDG-04:** Finalizing a round requires every assigned judge to score every active photo. Pausing does not finalize or erase votes. The administrator initiates the top-five stage and explicitly starts the final round under JDG-13 and JDG-14; the exact controls require UI review.
- **JDG-05:** During an open round, judges see only their own scores. Administrators see progress and totals. Visibility after closure remains open.

## Placement and ties

- **JDG-06:** A photo reaching a later main round ranks above photos eliminated earlier. Within an eliminated group, that round's totals establish order. Award first through fifth through the explicit placement sequence in JDG-13 and JDG-14, rather than treating a median tie as a placement tiebreaker.
- **JDG-07:** Ties affecting entry into the top five or awarded places require a dedicated scoring round among only the relevant tied photos. Median-cutoff ties instead advance together under JDG-03. Prior scores do not break the tie. A repeated tie remains unresolved until another tie round resolves it; administrators cannot silently pick a winner.
- **JDG-08:** Tie rounds resolve only the relevant tied group or boundary; they must not promote those photos above otherwise higher-ranked photos merely because they played an extra round.
- **JDG-09:** Store raw scores, assigned judges, round participants, advancement decisions, tie resolution, and administrator actions. The same recorded inputs and rule version must reproduce the same results. Do not use random ordering, upload times, or database IDs as hidden sporting tiebreakers.

- **JDG-13:** The administrator explicitly initiates top-five selection rather than applying another median elimination that could discard needed finalists. Use current-round totals to select the five highest-scoring photos; resolve a tie crossing fifth place before advancement. Photos already above that tied group keep their positions. This stage is distinct from median elimination.
- **JDG-14:** Once five photos remain, establish fifth place from that stage's lowest score and remove that photo. The remaining four start a fresh scoring round to establish fourth; the remaining three start another fresh round to establish third. The remaining two start a fresh final to determine first and second. Resolve a tie affecting the position being assigned before continuing. Do not halve these placement groups. A final must contain at least two photos.
- **JDG-15:** If all totals in a median elimination round are equal, repeat scoring with all those photos in a new administrator-started round; do not silently eliminate anyone. Each repeat or dedicated tie round has fresh scores and preserved history under JDG-02 and JDG-09. There is no automatic retry limit or administrator-selected winner.

## Anonymous presentation and score revisions

- **JDG-10:** Judges see an anonymous entry ID and the photo, not the photographer's identity. Do not expose member names, original filenames, or identifying metadata through judge-facing screens, responses, or media delivery. Keep the submitted original private and separately preserved under [MED](media.md). Decisions about photographer-identifying content embedded in the image itself remain open.
- **JDG-11:** Save each score individually with visible confirmation only after server acknowledgment. Judges may revise their own scores while the round is open. Record audited revisions rather than erasing history; the latest accepted score is the current score, not an additional vote. Judges still see only their own scores as required by JDG-05.
- **JDG-12:** Enforce score authorization and round closure on the server. Once a round closes, reject new or revised scores even from a stale screen. Serialize score changes and closure so the finalized results consistently reflect accepted votes. Reopening or correcting a closed round requires a separately approved procedure.

## Acceptance scenarios

- Totals of 15, 13, 10, 10, 10, 10, 7, 6, and 4 have median 10: six photos advance, including every photo tied at 10.
- Totals of 15, 12, 10, 9, 7, and 3 have median 9.5: only 15, 12, and 10 advance; do not round the median.
- Every photo scoring 10 causes a new scoring round with the same photos and no carried-over scores.
- Top-five selection with totals 15, 14, 13, 12, 10, and 10 requires a tie round between only the last two for one remaining place. The first four are unaffected.
- Five finalists score 15, 14, 12, 9, and 6: the photo scoring 6 places fifth. Fresh four-photo totals establish fourth, fresh three-photo totals establish third, and a fresh two-photo final establishes first and second.
- A tie for the lowest score during a placement stage blocks that placement until a dedicated tie round resolves it; it does not reset unrelated photos' positions.
- A tie between third and fourth requires resolution because different league points are awarded.
- Incomplete voting prevents closure; duplicate vote requests cannot create duplicate judge/photo/round records.
- A judge-facing response and photo delivery reveal neither photographer names nor original filenames or identifying metadata, even when those exist in the administrator's source data.
- A judge changing a score from 3 to 5 during an open round leaves one current score of 5 and an audit trail of both accepted values; totals use 5 once.
- A failed or unacknowledged score save does not display success. Another judge cannot change that score through a forged request.
- A score revision arriving after closure is rejected without changing finalized totals; concurrent revision and closure cannot produce contradictory results.

## Open decisions

- Corrections and reopening after closure, retry/conflict UX, and how paused states affect voting. Open-round editing and closed-round locking are confirmed.
- Judge-code expiration, individual judge identification, lost connections, replacement judges, and abstentions/conflicts of interest.
- Optional comments, photographer-identifying marks within photo pixels, presentation order, remaining scoring interactions, and which results judges see after closing. Anonymous judge-facing data and individual acknowledged saves are confirmed.
- Exact pause/resume/stop states. Stopping requires a clear warning and two explicit confirmation actions; specify whether an irreversible stop differs from a reversible pause before implementation.
- The precise UI for initiating top-five selection, and placement handling when fewer than five entries exist or fewer than two eligible photos remain. Do not invent missing placements or a one-photo final.
- Annual and monthly champion judging procedures are not yet confirmed to use this same round system. Fractional judge scores remain open; the median may be fractional independently of that decision.
