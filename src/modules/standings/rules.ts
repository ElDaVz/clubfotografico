import { AppError } from "../../shared/errors";
export const POINT_RULE_VERSION = "league-1";
export const PLACE_POINTS = [0, 20, 15, 10, 5, 3] as const;
export type Division = "Master" | "A" | "B" | "C";
export type Filters = {
  year: number;
  month?: number;
  division?: Division;
  category?: "bw" | "color";
};
export function parseFilters(input: Record<string, unknown>): Filters {
  const year = Number(
    input.seasonYear ??
      input.year ??
      new Date().toLocaleDateString("en-CA", {
        timeZone: "America/Guatemala",
        year: "numeric",
      }),
  );
  const selectedJornada = input.jornada ?? input.month;
  const month =
    selectedJornada !== undefined &&
    selectedJornada !== null &&
    selectedJornada !== ""
      ? Number(selectedJornada)
      : undefined;
  const division =
    input.division === "all" ? undefined : input.division || undefined;
  const category = input.category || undefined;
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 9999 ||
    (month !== undefined &&
      (!Number.isInteger(month) || month < 1 || month > 11)) ||
    (division !== undefined &&
      !["Master", "A", "B", "C"].includes(String(division))) ||
    (category !== undefined && !["bw", "color"].includes(String(category)))
  )
    throw new AppError("Filtros de clasificación inválidos.");
  return {
    year,
    month,
    division: division as Filters["division"],
    category: category as Filters["category"],
  };
}
export function integerDelta(value: unknown) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value === 0 ||
    Math.abs(value) > 2_147_483_647
  )
    throw new AppError("Introduce un ajuste entero distinto de cero.");
  return value;
}
export function reviewedRevision(value: unknown) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1)
    throw new AppError("Revisión inválida.");
  return value;
}
export type RankingInput = {
  memberId: string;
  name: string;
  participation: number;
  placement: number;
  monthlyBonus: number;
  monthlyWins: number;
  adjustments: number;
  total: number;
  places: number[];
};
function sportingCompare(a: RankingInput, b: RankingInput) {
  return (
    b.total - a.total ||
    b.monthlyWins - a.monthlyWins ||
    Array.from({ length: 5 }, (_, i) => b.places[i] - a.places[i]).find(
      (difference) => difference !== 0,
    ) ||
    0
  );
}
export function rankMembers(rows: RankingInput[]) {
  const ordered = [...rows].sort(
    (a, b) =>
      sportingCompare(a, b) ||
      a.name.localeCompare(b.name, "es") ||
      a.memberId.localeCompare(b.memberId),
  );
  let rank = 0;
  return ordered.map((row, index) => {
    if (!index || sportingCompare(ordered[index - 1], row)) rank = index + 1;
    return { ...row, rank };
  });
}
