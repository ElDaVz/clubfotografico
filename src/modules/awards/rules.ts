const divisions = ["Master", "A", "B", "C"];
export type MonthlySource = {
  completed: string[];
  snapshot: { id: string; division: string }[];
  placements: { id: string; division: string; place: number }[];
};

// Eligibility comes from recorded division results, never a manually edited gallery.
export function monthlyCandidates(source: MonthlySource) {
  if (!divisions.every((d) => source.completed.includes(d))) return [];
  const winners = divisions.map((division) => {
    const placed = source.placements.filter(
      (p) => p.division === division && p.place === 1,
    );
    return placed.length === 1 &&
      source.snapshot.some(
        (p) => p.id === placed[0].id && p.division === division,
      )
      ? placed[0].id
      : null;
  });
  return winners.every((id): id is string => id !== null) &&
    new Set(winners).size === 4
    ? winners
    : [];
}
