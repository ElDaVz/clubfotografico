import { expect, it } from "vitest";
import { monthlyCandidates } from "../../src/modules/awards/rules";

const completed = ["Master", "A", "B", "C"];
const snapshot = completed.map((division, i) => ({
  id: `photo-${i}`,
  division,
}));
const placements = snapshot.map((p) => ({ ...p, place: 1 }));
it("has no candidates without participants and preserves division order across empty fields", () => {
  expect(
    monthlyCandidates({ completed, snapshot: [], placements: [] }),
  ).toEqual([]);
  const selected = [snapshot[3], snapshot[1]];
  expect(
    monthlyCandidates({
      completed,
      snapshot: selected,
      placements: selected.map((p) => ({ ...p, place: 1 })),
    }),
  ).toEqual([snapshot[1].id, snapshot[3].id]);
});
it.each([1, 2, 3])(
  "derives %i candidates when the other divisions are empty",
  (count) => {
    expect(
      monthlyCandidates({
        completed,
        snapshot: snapshot.slice(0, count),
        placements: placements.slice(0, count),
      }),
    ).toEqual(snapshot.slice(0, count).map((p) => p.id));
  },
);
it("derives exactly four candidates from the recorded first places", () => {
  expect(monthlyCandidates({ completed, snapshot, placements })).toEqual(
    snapshot.map((p) => p.id),
  );
});
it("rejects incomplete, duplicate, missing and mismatched division winners", () => {
  expect(
    monthlyCandidates({
      completed,
      snapshot: [...snapshot, snapshot[0]],
      placements,
    }),
  ).toEqual([]);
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
