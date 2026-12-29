import { AppError } from "../../shared/errors";

// Shared with browser screens: keep free of server-only imports.
export type Division = "Master" | "A" | "B" | "C";
export type ImportRow = { name: string; nameKey: string; division: Division };
export const capacities = { Master: 3, A: 8, B: 10 } as const;

export function checkCapacity(
  existing: { division: Division; active: boolean }[],
  incoming: Pick<ImportRow, "division">[],
) {
  for (const division of ["Master", "A", "B"] as const) {
    const count =
      existing.filter((row) => row.active && row.division === division).length +
      incoming.filter((row) => row.division === division).length;
    if (count > capacities[division])
      throw new AppError(
        `La división ${division} admite ${capacities[division]} socios activos.`,
      );
  }
}
