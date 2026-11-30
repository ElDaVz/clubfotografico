# Guided judging interface review

See the approved [judging requirements](../../../specs/judging.md) and [UI requirements](../../../specs/publishing.md).

- Administrator: division selector and one primary advance action beside the full photo; judge completion indicators above. Closed rounds replace advance with a concise result summary and explicit next-stage actions. Judge management remains in a disclosure panel; one Abrir proyección button opens/focuses the anonymous window without link-management fields.
- Phone: own judge name and anonymous photo first, native browser pinch zoom, five large score buttons, optional comment and review action. Confirmation repeats the judge identity and selected score/comment and explains finality. After acknowledgment show Voto registrado and wait for the administrator.
- Projection: neutral background, full uncropped image, small division/round label. Score bubbles appear together only on administrator reveal. No identity, title, judge mapping, management controls or comments.

Clara Minimal surfaces; local Poppins/Inter. Desktop control stacks on mobile. Statuses use text and icons as well as color. Fullscreen projection opens independently of the private administrator workspace.

## Next UX iteration — proposal awaiting review

Requested improvements: a bounded judge workspace, an unmistakable acknowledged-vote check and waiting animation, a richer administrator dashboard, readable photo identification, and animated projection transitions/reveals with purposeful icons. The duplicate-key repair is covered independently by JDG-24; the redesign below is not implemented or approved in detail.

- Judge: keep one current photo in a stable workspace. Replace scoring controls with the confirmed score, a check and a subtle waiting indicator after server acknowledgment. Distinguish waiting for judges, waiting for administrator reveal, and waiting for the next photo. A new round/entry resets the ballot; polling does not replay transitions or append cards.
- Administrator: propose tabs En vivo, Puestos, Rondas and Comentarios. En vivo combines the current photo, three judge statuses and one phase-appropriate primary action. Puestos uses photo thumbnails, identity and placement; Rondas provides a selectable timeline with totals and advancement/tie decisions; Comentarios provides filters and a private detail panel instead of an ever-growing feed.
- Projection: propose division/theme opening scenes, uncropped photo scenes, simultaneous animated anonymous score reveal, and concise round transitions. Retain manual administrator advancement; animations never change voting, auto-advance or reveal early. Keep fullscreen and optional audio controls as accessible icons with labels/tooltips; support reduced motion and a silent experience.
- Identification: current Foto 003 labels come from the event's shuffled snapshot at event start, not the current round position. Propose a persisted anonymous display alias plus a stable event-unique code, shown consistently in all rounds and administrative records. Show Foto 2 de 12 separately as progress. Do not expose the submitted title without explicitly revisiting JDG-18.

Review questions: approve anonymous aliases versus submitted titles; decide whether reactions are system effects or audience input; approve opt-in audio behavior and review visual mockups before implementing the redesign. Audience input, if requested, requires its own access/moderation scope and cannot affect judging.
