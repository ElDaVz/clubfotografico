import { expect, it } from "vitest";
import { monthlyCandidates } from "../../src/modules/awards/rules";

const completed = ["Master", "A", "B", "C"];
const snapshot = completed.map((division, i) => ({
  id: `photo-${i}`,
  division,
}));
const placements = snapshot.map((p) => ({ ...p, place: 1 }));
it("derives exactly four candidates from the recorded first places", () => {
  expect(monthlyCandidates({ completed, snapshot, placements })).toEqual(
    snapshot.map((p) => p.id),
  );
});
it("rejects incomplete, duplicate, missing and mismatched division winners", () => {
  expect(monthlyCandidates({ completed: ["A"], snapshot, placements })).toEqual(
    [],
  );
  expect(
    monthlyCandidates({ completed, snapshot, placements: placements.slice(1) }),
  ).toEqual([]);
  expect(
    monthlyCandidates({
      completed,
      snapshot,
      placements: [...placements, placements[0]],
    }),
  ).toEqual([]);
  expect(
    monthlyCandidates({ completed, snapshot: snapshot.slice(1), placements }),
  ).toEqual([]);
  expect(
    monthlyCandidates({
      completed,
      snapshot,
      placements: placements.map((p) => ({ ...p, division: "C" })),
    }),
  ).toEqual([]);
});
