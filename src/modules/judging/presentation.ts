/** Stable identifiers belong to administrative snapshots, never anonymous views. */
export function photoCode(
  photo: { id: string; division: string },
  snapshot: { id: string; division: string }[],
) {
  const compact = photo.id.replaceAll("-", "").toUpperCase();
  for (let length = 8; length <= 32; length += 4) {
    const prefix = compact.slice(0, length);
    if (
      !snapshot.some(
        (p) =>
          p.id !== photo.id &&
          p.division === photo.division &&
          p.id.replaceAll("-", "").toUpperCase().startsWith(prefix),
      )
    )
      return `${photo.division}-${prefix}`;
  }
  throw new Error("Duplicate judging entry");
}

export function roundProgress(
  round: { state: string; cursor: number; plan: { entries: string[] } } | null,
) {
  if (!round || !round.plan.entries.length) return 0;
  if (["closed", "decided"].includes(round.state)) return 100;
  const revealed = round.cursor + (round.state === "revealed" ? 1 : 0);
  return Math.min(99, Math.floor((revealed / round.plan.entries.length) * 100));
}

export const RESULTS_PAGE_SIZE = 12;

/** Describe only confirmed decisions, including photos retained outside a tie. */
export function roundOutcome(
  id: string,
  decision: import("./rules").Decision | null,
) {
  if (!decision) return "Pendiente";
  const place = decision.placed.find((p) => p.id === id)?.place;
  if (place) return `${place}.º puesto`;
  const next = decision.next;
  if (next?.entries.includes(id))
    return next.kind === "tie" ? "Desempate" : "Clasificada";
  if (next?.kind === "tie") {
    if (next.tie?.retained.includes(id)) return "Clasificada";
    if (next.tie?.purpose === "last" && next.tie.base.some((p) => p.id === id))
      return "En espera";
  }
  return "No continúa";
}
