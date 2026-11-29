# Judging and Round Ranking

Status: ranking, anonymous presentation, and score revision rules confirmed; operational details pending. See the [index](README.md), [competitions](competitions.md), and [standings](standings.md).

## Scores and rounds

- **JDG-01:** Ordinarily three invited judges score photos from their phones. Each assigned judge gives each active photo a score from 1 through 10; a photo scored 10 by each of three judges totals 30. Whether fractional scores are permitted remains open.
- **JDG-02:** Each round has independent scores. Advancing photos begin the next round unscored. Retain all prior scores; they neither accumulate nor protect a photo from elimination.
- **JDG-03:** The administrator starts every round and selects how many photos advance. Rank by the sum of the current round's assigned judge scores. There is no fixed number of rounds or fixed elimination fraction.
- **JDG-04:** Finalizing a round requires every assigned judge to score every active photo. Pausing does not finalize or erase votes. The administrator must explicitly confirm that a round is the final round; the exact control flow requires UI design.
- **JDG-05:** During an open round, judges see only their own scores. Administrators see progress and totals. Visibility after closure remains open.

## Placement and ties

- **JDG-06:** A photo reaching a later main round ranks above photos eliminated earlier. Within an eliminated group, that round's totals establish order. Final-round totals rank its remaining photos. Use this ordering to determine first through fifth where enough entries exist.
- **JDG-07:** Ties affecting advancement or awarded places require a dedicated scoring round among the tied photos. Prior scores do not break the tie. A repeated tie remains unresolved until another tie round resolves it; administrators cannot silently pick a winner.
- **JDG-08:** Tie rounds resolve only the relevant tied group or boundary; they must not promote those photos above otherwise higher-ranked photos merely because they played an extra round.
- **JDG-09:** Store raw scores, assigned judges, round participants, advancement decisions, tie resolution, and administrator actions. The same recorded inputs and rule version must reproduce the same results. Do not use random ordering, upload times, or database IDs as hidden sporting tiebreakers.

## Anonymous presentation and score revisions

- **JDG-10:** Judges see an anonymous entry ID and the photo, not the photographer's identity. Do not expose member names, original filenames, or identifying metadata through judge-facing screens, responses, or media delivery. Keep the submitted original private and separately preserved under [MED](media.md). Decisions about photographer-identifying content embedded in the image itself remain open.
- **JDG-11:** Save each score individually with visible confirmation only after server acknowledgment. Judges may revise their own scores while the round is open. Record audited revisions rather than erasing history; the latest accepted score is the current score, not an additional vote. Judges still see only their own scores as required by JDG-05.
- **JDG-12:** Enforce score authorization and round closure on the server. Once a round closes, reject new or revised scores even from a stale screen. Serialize score changes and closure so the finalized results consistently reflect accepted votes. Reopening or correcting a closed round requires a separately approved procedure.

## Acceptance scenarios

- Five photos score 30, 29, 28, 27, and 26; two advance. The eliminated photos place third, fourth, and fifth. Fresh finalist totals of 18 and 24 make the original second photo the winner.
- A three-photo final determines first through third; earlier eliminations supply fourth and fifth.
- A tie at an advancement cutoff blocks advancement until a tie round resolves the boundary.
- A tie between third and fourth requires resolution because different league points are awarded.
- Incomplete voting prevents closure; duplicate vote requests cannot create duplicate judge/photo/round records.
- A judge-facing response and photo delivery reveal neither photographer names nor original filenames or identifying metadata, even when those exist in the administrator's source data.
- A judge changing a score from 6 to 8 during an open round leaves one current score of 8 and an audit trail of both accepted values; totals use 8 once.
- A failed or unacknowledged score save does not display success. Another judge cannot change that score through a forged request.
- A score revision arriving after closure is rejected without changing finalized totals; concurrent revision and closure cannot produce contradictory results.

## Open decisions

- Corrections and reopening after closure, retry/conflict UX, and how paused states affect voting. Open-round editing and closed-round locking are confirmed.
- Judge-code expiration, individual judge identification, lost connections, replacement judges, and abstentions/conflicts of interest.
- Optional comments, photographer-identifying marks within photo pixels, presentation order, remaining scoring interactions, and which results judges see after closing. Anonymous judge-facing data and individual acknowledged saves are confirmed.
- Exact pause/resume/stop states. Stopping requires a clear warning and two explicit confirmation actions; specify whether an irreversible stop differs from a reversible pause before implementation.
- How to handle no-elimination rounds and validate advance counts; annual and monthly champion judging procedures are not yet confirmed to use this same round system.
