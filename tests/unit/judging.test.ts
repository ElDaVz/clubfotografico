import { describe, expect, it } from "vitest";
import {
  decide,
  median,
  podiumLimit,
  score,
  type Plan,
} from "../../src/modules/judging/rules";
const totals = (values: number[]) =>
  values.map((total, i) => ({ id: String(i), total }));
const elimination = (n: number): Plan => ({
  kind: "elimination",
  entries: Array.from({ length: n }, (_, i) => String(i)),
});
describe("JDG deterministic decisions", () => {
  it("accepts integer scores only", () => {
    for (const n of [1, 2, 3, 4, 5]) expect(score(n)).toBe(n);
    for (const n of [0, 6, 1.5, "3", null, NaN])
      expect(() => score(n)).toThrow();
  });
  it("keeps the exact fractional median and every boundary tie", () => {
    expect(median([15, 12, 10, 9, 7, 3])).toBe(9.5);
    const t = totals([15, 13, 10, 10, 10, 10, 7, 6, 4]);
    expect(decide(elimination(9), t).next?.entries).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
  });
  it("repeats an all-equal round and blocks loss of needed finalists", () => {
    const p = elimination(8);
    expect(decide(p, totals(Array(8).fill(10))).next).toEqual(p);
    expect(() => decide(elimination(6), totals([15, 12, 10, 9, 7, 3]))).toThrow(
      /cinco/,
    );
  });
  it("uses a boundary-only top-five tie and then awards fifth without promoting tie participants", () => {
    const t = totals([15, 14, 13, 12, 10, 10]);
    const d = decide(elimination(6), t, "top-five");
    expect(d.next?.entries).toEqual(["4", "5"]);
    const resolved = decide(d.next!, [
      { id: "4", total: 13 },
      { id: "5", total: 8 },
    ]);
    expect(resolved.placed).toEqual([{ id: "4", place: 5 }]);
    expect(resolved.next?.entries).toEqual(["0", "1", "2", "3"]);
  });
  it("preserves fixed finalists across repeated and partially resolved ties", () => {
    const d = decide(
      elimination(8),
      totals([15, 14, 10, 10, 10, 10, 10, 3]),
      "top-five",
    );
    const a = decide(d.next!, [
      { id: "2", total: 15 },
      { id: "3", total: 12 },
      { id: "4", total: 10 },
      { id: "5", total: 10 },
      { id: "6", total: 4 },
    ]);
    expect(a.next?.entries).toEqual(["4", "5"]);
    const b = decide(a.next!, [
      { id: "4", total: 10 },
      { id: "5", total: 10 },
    ]);
    expect(b.next).toEqual(a.next);
    const c = decide(b.next!, [
      { id: "4", total: 12 },
      { id: "5", total: 9 },
    ]);
    expect(c.next?.kind).toBe("tie");
    expect(c.next?.entries).toEqual(["2", "3", "4"]);
  });
  it("assigns successive places using fresh rounds and resolves a final tie", () => {
    let p: Plan = { kind: "placement", entries: ["0", "1", "2", "3", "4"] };
    const fifth = decide(p, totals([15, 14, 12, 9, 6]));
    expect(fifth.placed).toEqual([{ id: "4", place: 5 }]);
    p = fifth.next!;
    const fourth = decide(p, [
      { id: "0", total: 8 },
      { id: "1", total: 9 },
      { id: "2", total: 10 },
      { id: "3", total: 11 },
    ]);
    expect(fourth.placed).toEqual([{ id: "0", place: 4 }]);
    const third = decide(fourth.next!, [
      { id: "1", total: 10 },
      { id: "2", total: 10 },
      { id: "3", total: 13 },
    ]);
    expect(third.next?.entries).toEqual(["1", "2"]);
    const tiebreak = decide(third.next!, [
      { id: "1", total: 9 },
      { id: "2", total: 12 },
    ]);
    expect(tiebreak.placed).toEqual([{ id: "1", place: 3 }]);
    const final = decide(tiebreak.next!, [
      { id: "2", total: 12 },
      { id: "3", total: 12 },
    ]);
    const winner = decide(final.next!, [
      { id: "2", total: 15 },
      { id: "3", total: 14 },
    ]);
    expect(winner.placed).toEqual([
      { id: "3", place: 2 },
      { id: "2", place: 1 },
    ]);
    expect(winner.next).toBeNull();
  });
  it("rejects incomplete or duplicate inputs", () => {
    expect(() => decide(elimination(2), [{ id: "0", total: 10 }])).toThrow();
    expect(() =>
      decide(elimination(2), [
        { id: "0", total: 10 },
        { id: "0", total: 11 },
      ]),
    ).toThrow();
  });
  it("uses a top-three podium limit for Master and top-five for A–C", () => {
    expect(podiumLimit("Master")).toBe(3);
    for (const division of ["A", "B", "C"])
      expect(podiumLimit(division)).toBe(5);
    expect(() =>
      decide(elimination(4), totals([15, 12, 9, 6]), "median", 3),
    ).toThrow(/tres/);
    const tie = decide(
      elimination(4),
      totals([15, 14, 10, 10]),
      "top-three",
      3,
    );
    expect(tie.next?.kind).toBe("tie");
    expect(tie.next?.entries).toEqual(["2", "3"]);
    const resolved = decide(tie.next!, [
      { id: "2", total: 12 },
      { id: "3", total: 9 },
    ]);
    expect(resolved.placed).toEqual([{ id: "2", place: 3 }]);
    expect(resolved.next?.entries).toEqual(["0", "1"]);
    const final = decide(resolved.next!, [
      { id: "0", total: 15 },
      { id: "1", total: 13 },
    ]);
    expect(final.placed).toEqual([
      { id: "1", place: 2 },
      { id: "0", place: 1 },
    ]);
    expect(final.next).toBeNull();
  });
  it("uses winner-only selection with tie rounds for annual competitions", () => {
    for (const competition of ["master_shot", "annual_color", "annual_bw"])
      expect(podiumLimit(competition)).toBe(1);
    expect(() =>
      decide(elimination(3), totals([15, 10, 8]), "median", 1),
    ).not.toThrow();
    const survivor = decide(elimination(2), totals([15, 10]), "median", 1);
    expect(survivor).toEqual({ next: null, placed: [{ id: "0", place: 1 }] });
    const tie = decide(elimination(3), totals([14, 14, 9]), "top-one", 1);
    expect(tie.next?.kind).toBe("tie");
    expect(tie.next?.entries).toEqual(["0", "1"]);
    const resolved = decide(tie.next!, [
      { id: "0", total: 13 },
      { id: "1", total: 15 },
    ]);
    expect(resolved.placed).toEqual([{ id: "1", place: 1 }]);
    expect(resolved.next).toBeNull();
    const direct = decide(elimination(3), totals([12, 15, 10]), "top-one", 1);
    expect(direct.placed).toEqual([{ id: "1", place: 1 }]);
    expect(direct.next).toBeNull();
  });
});
