const divisions = ["Master", "A", "B", "C"];
export const MONTHLY_RULE_VERSION = "deliberation-v2";
export type MonthlySource = {
  completed: string[];
  snapshot: { id: string; division: string }[];
  placements: { id: string; division: string; place: number }[];
};

// Eligibility comes from recorded division results, never a manually edited gallery.
export function monthlyCandidates(source: MonthlySource) {
  if (!divisions.every((d) => source.completed.includes(d))) return [];
  if (
    new Set(source.snapshot.map((p) => p.id)).size !== source.snapshot.length ||
    source.snapshot.some((p) => !divisions.includes(p.division)) ||
    source.placements.some((p) => !divisions.includes(p.division))
  )
    return [];
  const winners = divisions.map((division) => {
    const photos = source.snapshot.filter((p) => p.division === division);
    const placed = source.placements.filter(
      (p) => p.division === division && p.place === 1,
    );
    if (!photos.length && !placed.length) return undefined;
    return placed.length === 1 &&
      photos.some((p) => p.id === placed[0].id && p.division === division)
      ? placed[0].id
      : null;
  });
  if (winners.some((id) => id === null)) return [];
  return winners.filter((id): id is string => typeof id === "string");
}
