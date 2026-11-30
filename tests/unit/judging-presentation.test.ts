import { expect, it } from "vitest";
import {
  photoCode,
  roundProgress,
} from "../../src/modules/judging/presentation";

it("JDG-25 resolves short-code collisions deterministically without changing entry order", () => {
  const a = { id: "12345678-abcd-4000-8000-000000000001", division: "C" };
  const b = { id: "12345678-ffff-4000-8000-000000000002", division: "C" };
  expect(photoCode(a, [a, b])).toBe("C-12345678ABCD");
  expect(photoCode(b, [b, a])).toBe("C-12345678FFFF");
  expect(photoCode(a, [a])).toBe("C-12345678");
});

it("JDG-26 counts revealed photos but reserves completion for manual closure", () => {
  const round = { state: "open", cursor: 0, plan: { entries: ["a", "b"] } };
  expect(roundProgress(null)).toBe(0);
  expect(roundProgress(round)).toBe(0);
  expect(roundProgress({ ...round, state: "revealed" })).toBe(50);
  expect(roundProgress({ ...round, cursor: 1 })).toBe(50);
  expect(roundProgress({ ...round, cursor: 1, state: "revealed" })).toBe(99);
  expect(roundProgress({ ...round, cursor: 1, state: "closed" })).toBe(100);
  expect(roundProgress({ ...round, state: "decided" })).toBe(100);
});
