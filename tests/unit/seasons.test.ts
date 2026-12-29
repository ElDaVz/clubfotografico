import { describe, expect, it } from "vitest";
import {
  parseAssignments,
  proposeSeason,
  reviewAssignments,
  type SeasonMember,
} from "../../src/modules/seasons/rules";

type Division = SeasonMember["division"];
const person = (
  division: Division,
  position: number,
  total: number,
  participation = 1,
): SeasonMember => ({
  memberId: `${division}${position}`,
  name: `${division} ${String(position).padStart(2, "0")}`,
  division,
  participation,
  placement: 0,
  monthlyBonus: 0,
  monthlyWins: 0,
  adjustments: 0,
  total,
  places: [0, 0, 0, 0, 0],
});
const division = (name: Division, size: number) =>
  Array.from({ length: size }, (_, i) => person(name, i + 1, 100 - i));
const full = () => [
  ...division("Master", 3),
  ...division("A", 8),
  ...division("B", 10),
  ...division("C", 6),
];
const proposed = (proposal: ReturnType<typeof proposeSeason>) =>
  Object.fromEntries(
    proposal.rows.map((row) => [row.memberId, row.proposed ?? undefined]),
  );

describe("season movement", () => {
  it("MEM-02 exchanges members and preserves the capacities", () => {
    const proposal = proposeSeason(full());
    expect(proposal.ties).toEqual([]);
    expect(
      proposal.rows
        .filter((row) => row.proposed !== row.from)
        .map((row) => [row.memberId, row.proposed]),
    ).toEqual([
      ["Master3", "A"],
      ["A1", "Master"],
      ["A7", "B"],
      ["A8", "B"],
      ["B1", "A"],
      ["B2", "A"],
      ["B9", "C"],
      ["B10", "C"],
      ["C1", "B"],
      ["C2", "B"],
    ]);
    const review = reviewAssignments(proposal, proposed(proposal));
    expect(review).toMatchObject({
      pending: [],
      exceeded: [],
      adjusted: false,
      counts: { Master: 3, A: 8, B: 10, C: 6 },
    });
  });
  it("leaves only ties crossing the cutoff to the administrator", () => {
    const members = full();
    // B1/B2 tie inside the promoted places; A6/A7/A8 compete for two places.
    members.find((row) => row.memberId === "B2")!.total = 100;
    for (const id of ["A6", "A7", "A8"])
      members.find((row) => row.memberId === id)!.total = 10;
    const proposal = proposeSeason(members);
    expect(proposal.ties).toEqual([
      {
        from: "A",
        to: "B",
        slots: 2,
        memberIds: expect.arrayContaining(["A6", "A7", "A8"]),
      },
    ]);
    const choices = proposed(proposal);
    expect(reviewAssignments(proposal, choices).pending).toHaveLength(3);
    expect(() => parseAssignments(proposal, choices)).toThrow(/cada socio/);
    Object.assign(choices, { A6: "A", A7: "B", A8: "B" });
    expect(reviewAssignments(proposal, choices)).toMatchObject({
      pending: [],
      adjusted: false,
    });
    expect(parseAssignments(proposal, choices)).toEqual(choices);
    // Moving a different number than the rule is an adjustment.
    expect(reviewAssignments(proposal, { ...choices, A7: "A" }).adjusted).toBe(
      true,
    );
  });
  it("never promotes members without participation or moves one member twice", () => {
    const proposal = proposeSeason([
      person("A", 1, 20),
      person("A", 2, 5),
      person("C", 1, 0, 0),
    ]);
    expect(proposed(proposal)).toEqual({ A1: "Master", A2: "B", C1: "C" });
  });
  it("rejects assignments over capacity, incomplete or for unknown members", () => {
    const proposal = proposeSeason(full());
    const choices = proposed(proposal);
    expect(() =>
      parseAssignments(proposal, { ...choices, C3: "Master" }),
    ).toThrow(/Master admite 3/);
    expect(() => parseAssignments(proposal, { ...choices, X: "C" })).toThrow();
    expect(() => parseAssignments(proposal, { ...choices, C3: "Z" })).toThrow();
  });
});
