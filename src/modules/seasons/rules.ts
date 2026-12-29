import { rankMembers, type RankingInput } from "../standings/rules";
import {
  capacities,
  checkCapacity,
  type Division,
} from "../membership/capacity";
import { AppError } from "../../shared/errors";

export const seasonDivisions = ["Master", "A", "B", "C"] as const;
/** MEM-02: members exchanged across each boundary, from higher to lower. */
export const boundaries = [
  { upper: "Master", lower: "A", moves: 1 },
  { upper: "A", lower: "B", moves: 2 },
  { upper: "B", lower: "C", moves: 2 },
] as const;

export type SeasonMember = RankingInput & { division: Division };
export type SeasonRow = {
  memberId: string;
  name: string;
  from: Division;
  /** Null while a tie at the cutoff needs an administrator decision. */
  proposed: Division | null;
  rank: number;
  total: number;
};
export type SeasonTie = {
  from: Division;
  to: Division;
  slots: number;
  memberIds: string[];
};
export type SeasonProposal = { rows: SeasonRow[]; ties: SeasonTie[] };
type Ranked = SeasonMember & { rank: number };

/** Takes whole rank groups in order; a group crossing the limit stays tied. */
function take(ordered: Ranked[], slots: number) {
  const selected: Ranked[] = [];
  for (let index = 0; index < ordered.length && selected.length < slots; ) {
    const group = ordered.filter((row) => row.rank === ordered[index].rank);
    if (selected.length + group.length > slots)
      return { selected, tied: group, open: slots - selected.length };
    selected.push(...group);
    index += group.length;
  }
  return { selected, tied: [] as Ranked[], open: 0 };
}

/** Active members only, so the next one takes an inactive member's place. */
export function proposeSeason(members: SeasonMember[]): SeasonProposal {
  const rows: SeasonRow[] = [];
  const ties: SeasonTie[] = [];
  for (const division of seasonDivisions) {
    const ranked = rankMembers(
      members.filter((member) => member.division === division),
    ) as Ranked[];
    const proposed = new Map<string, Division | null>();
    const move = (
      candidates: Ranked[],
      slots: number,
      destination: Division,
    ) => {
      const result = take(candidates, slots);
      for (const row of result.selected)
        proposed.set(row.memberId, destination);
      for (const row of result.tied) proposed.set(row.memberId, null);
      if (result.tied.length)
        ties.push({
          from: division,
          to: destination,
          slots: result.open,
          memberIds: result.tied.map((row) => row.memberId),
        });
    };
    const up = boundaries.find((item) => item.lower === division);
    // Promotion rewards results: members without participation do not qualify.
    if (up)
      move(
        ranked.filter((row) => row.participation > 0),
        up.moves,
        up.upper,
      );
    const down = boundaries.find((item) => item.upper === division);
    if (down)
      move(
        ranked.filter((row) => !proposed.has(row.memberId)).reverse(),
        down.moves,
        down.lower,
      );
    for (const row of ranked)
      rows.push({
        memberId: row.memberId,
        name: row.name,
        from: division,
        proposed: proposed.has(row.memberId)
          ? proposed.get(row.memberId)!
          : division,
        rank: row.rank,
        total: row.total,
      });
  }
  return { rows, ties };
}

/** Every reason the current choices cannot be confirmed, plus whether they deviate. */
export function reviewAssignments(
  proposal: SeasonProposal,
  assignments: Record<string, Division | undefined>,
) {
  const pending = proposal.rows.filter((row) => !assignments[row.memberId]);
  const counts = Object.fromEntries(
    seasonDivisions.map((division) => [
      division,
      proposal.rows.filter((row) => assignments[row.memberId] === division)
        .length,
    ]),
  ) as Record<Division, number>;
  const exceeded = (["Master", "A", "B"] as const).filter(
    (division) => counts[division] > capacities[division],
  );
  const tied = new Set(proposal.ties.flatMap((tie) => tie.memberIds));
  const adjusted =
    proposal.rows.some(
      (row) =>
        !tied.has(row.memberId) && assignments[row.memberId] !== row.proposed,
    ) ||
    proposal.ties.some(
      (tie) =>
        tie.memberIds.filter((id) => assignments[id] === tie.to).length !==
          tie.slots ||
        tie.memberIds.some(
          (id) => assignments[id] !== tie.to && assignments[id] !== tie.from,
        ),
    );
  return { pending, counts, exceeded, adjusted };
}

export function parseAssignments(
  proposal: SeasonProposal,
  input: unknown,
): Record<string, Division> {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new AppError("Asignaciones inválidas.");
  const source = new Map(Object.entries(input));
  if (
    source.size !== proposal.rows.length ||
    proposal.rows.some(
      (row) => !seasonDivisions.includes(source.get(row.memberId) as Division),
    )
  )
    throw new AppError("Asigna una división a cada socio activo.");
  const assignments = Object.fromEntries(source) as Record<string, Division>;
  checkCapacity(
    [],
    proposal.rows.map((row) => ({ division: assignments[row.memberId] })),
  );
  return assignments;
}

export function direction(from: Division, to: Division) {
  const difference =
    seasonDivisions.indexOf(from) - seasonDivisions.indexOf(to);
  return difference > 0 ? "up" : difference < 0 ? "down" : "same";
}
