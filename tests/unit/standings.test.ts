import { describe, expect, it } from "vitest";
import {
  integerDelta,
  parseFilters,
  rankMembers,
  type RankingInput,
} from "../../src/modules/standings/rules";
import { standingsCsv } from "../../src/modules/standings/csv";
import type { TableView } from "../../src/modules/standings/service";
import { parse } from "csv-parse/sync";
const row = (
  memberId: string,
  values: Partial<RankingInput> = {},
): RankingInput => ({
  memberId,
  name: memberId,
  participation: 1,
  placement: 20,
  monthlyBonus: 0,
  monthlyWins: 0,
  adjustments: 0,
  total: 21,
  places: [1, 0, 0, 0, 0],
  ...values,
});
describe("PTS point rules", () => {
  it("prioritizes monthly victories over division places and total points over both", () => {
    const ranked = rankMembers([
      row("many-firsts", { places: [5, 0, 0, 0, 0] }),
      row("monthly", { monthlyWins: 1 }),
      row("points", { total: 22 }),
    ]);
    expect(ranked.map((r) => r.memberId)).toEqual([
      "points",
      "monthly",
      "many-firsts",
    ]);
  });
  it.each([0, 1, 2, 3, 4])(
    "uses place count %s after earlier criteria",
    (index) => {
      const places = [0, 0, 0, 0, 0];
      places[index] = 1;
      expect(
        rankMembers([
          row("alphabet-first", { places: [0, 0, 0, 0, 0] }),
          row("winner", { places }),
        ])[0].memberId,
      ).toBe("winner");
    },
  );
  it("retains shared ranks regardless of name/identity order and skips following positions", () => {
    expect(
      rankMembers([row("b"), row("a"), row("c", { total: 0 })]).map((r) => [
        r.memberId,
        r.rank,
      ]),
    ).toEqual([
      ["a", 1],
      ["b", 1],
      ["c", 3],
    ]);
  });
  it.each([
    { year: 2026, month: 12 },
    { year: 1999 },
    { year: 2026, division: "D" },
    { year: 2026, category: "portrait" },
  ])("rejects unsupported filters %j", (filters) => {
    expect(() => parseFilters(filters)).toThrow();
  });
  it.each([0, 1.5, "5", NaN, Infinity, 2147483648])(
    "rejects invalid delta %s",
    (delta) => {
      expect(() => integerDelta(delta)).toThrow();
    },
  );
  it("exports quoted Unicode and formula-safe cells with unchanged numeric totals", () => {
    const ranked = rankMembers([
      row("member", {
        name: '=HYPERLINK("evil")\nMaría, fotógrafa',
        adjustments: -1,
        total: 20,
      }),
    ]);
    const view = {
      filters: { year: 2026 },
      photos: [],
      rankings: ranked.map((row) => ({ ...row, divisions: ["C" as const] })),
      history: [],
      pendingMonthlyEvents: 1,
    } satisfies TableView;
    const parsed = parse(standingsCsv(view, false), {
      columns: true,
      bom: true,
    }) as Record<string, string>[];
    expect(parsed[0].socio).toBe('\'=HYPERLINK("evil")\nMaría, fotógrafa');
    expect(parsed[0].ajustes).toBe("-1");
    expect(parsed[0].total).toBe("20");
    expect(parsed[0].eventos_bonus_pendiente).toBe("1");
  });
});

it("accepts season/jornada filters and preserves old year/month links", () => {
  expect(parseFilters({ seasonYear: 2026, jornada: 11 })).toEqual(
    parseFilters({ year: 2026, month: 11 }),
  );
  expect(
    parseFilters({ seasonYear: 2026, year: 2025, jornada: 2, month: 1 }),
  ).toMatchObject({ year: 2026, month: 2 });
  for (const jornada of [0, -1, 12, "invalid"])
    expect(() => parseFilters({ seasonYear: 2026, jornada })).toThrow();
});

it("keeps General explicit without changing the API default or accepting unknown divisions", () => {
  expect(parseFilters({ seasonYear: 2026, division: "all" })).toEqual(
    parseFilters({ year: 2026 }),
  );
  for (const division of ["Master", "A", "B", "C"])
    expect(parseFilters({ seasonYear: 2026, division }).division).toBe(
      division,
    );
  expect(() =>
    parseFilters({ seasonYear: 2026, division: "General" }),
  ).toThrow();
});
