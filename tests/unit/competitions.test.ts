import { describe, expect, it } from "vitest";
import {
  divisions,
  eventStatus,
  lastTuesday,
  localStart,
  nominalPeriod,
  eventIdentity,
  eventLabel,
  parseDivisions,
  parseStart,
} from "../../src/modules/competitions/rules";

describe("League jornadas, calendar and configuration", () => {
  it("finds the last Tuesday including five-Tuesday and leap-year months", () => {
    expect(lastTuesday(2027, 1)).toBe("2027-01-26");
    expect(lastTuesday(2028, 2)).toBe("2028-02-29");
    expect(lastTuesday(2026, 11)).toBe("2026-11-24");
    expect(() => nominalPeriod(2027, 12)).toThrow(/jornada/);
    // Jornada numbers are unrelated to calendar months, including December.
    expect(parseStart("2027-12-04T18:00").toISOString()).toBe(
      "2027-12-05T00:00:00.000Z",
    );
    expect(() => nominalPeriod(2027.5, 1)).toThrow();
  });
  it("interprets and formats Guatemala time independently of the machine timezone", () => {
    expect(parseStart("2027-01-26T18:00").toISOString()).toBe(
      "2027-01-27T00:00:00.000Z",
    );
    expect(localStart("2027-01-27T00:00:00Z")).toBe("2027-01-26T18:00");
    for (const instant of [
      "2006-06-02T00:00:00.000Z",
      "2028-06-02T00:00:00.000Z",
    ]) {
      expect(parseStart(localStart(instant)).toISOString()).toBe(instant);
    }
    for (const invalid of [
      "2027-02-30T18:00",
      "2027-01-26T24:00",
      "2027-01-26T18:60",
      "2027-01-26T18:00Z",
      "bad",
    ])
      expect(() => parseStart(invalid)).toThrow();
  });
  it("permits incomplete drafts while rejecting ambiguous or invalid division configurations", () => {
    const draft = divisions.map((division) => ({
      division,
      theme: "",
      category: null,
    }));
    expect(parseDivisions(draft)).toHaveLength(4);
    expect(() =>
      parseDivisions([draft[0], draft[0], draft[2], draft[3]]),
    ).toThrow(/una sola vez/);
    expect(() =>
      parseDivisions(draft.map((row) => ({ ...row, category: "invalid" }))),
    ).toThrow(/Categoría/);
    expect(() =>
      parseDivisions(draft.map((row) => ({ ...row, theme: "x".repeat(201) }))),
    ).toThrow(/200/);
  });
  it("closes announced events at the exact deadline without treating drafts as closed", () => {
    const start = "2027-01-27T00:00:00.000Z";
    const deadline = Date.parse(start);
    expect(eventStatus("2027-01-01T00:00:00Z", start, deadline - 1)).toBe(
      "announced",
    );
    expect(eventStatus("2027-01-01T00:00:00Z", start, deadline)).toBe("closed");
    expect(eventStatus("2027-01-01T00:00:00Z", start, deadline + 1)).toBe(
      "closed",
    );
    expect(eventStatus(null, start, deadline + 1)).toBe("draft");
  });
});

it("separates league identity from December and following-year encounter dates", () => {
  const identity = { kind: "league", seasonYear: 2026, jornada: 11 };
  for (const date of ["2026-12-04T18:00", "2027-01-10T18:00"])
    expect(eventIdentity(identity, parseStart(date))).toEqual({
      year: 2026,
      month: 11,
      official: true,
      kind: "league",
    });
  expect(
    eventIdentity({ kind: "independent" }, parseStart("2026-12-04T18:00")),
  ).toEqual({ year: 2026, month: 12, official: false, kind: "independent" });
  expect(
    eventIdentity(
      { kind: "annual", seasonYear: 2026 },
      parseStart("2027-01-15T19:00"),
    ),
  ).toEqual({ year: 2026, month: 12, official: false, kind: "annual" });
  expect(() => eventIdentity({ ...identity, jornada: 12 }, new Date())).toThrow(
    /jornada/,
  );
  expect(() =>
    eventIdentity({ ...identity, kind: "independent" }, new Date()),
  ).toThrow(/independiente/);
  expect(() =>
    eventIdentity({ ...identity, kind: "other" }, new Date()),
  ).toThrow(/Tipo/);
  expect(eventLabel({ year: 2026, month: 12, official: false })).toBe(
    "Encuentro independiente",
  );
  expect(
    eventLabel({ year: 2026, month: 12, official: false, kind: "annual" }),
  ).toBe("Jornada anual · Liga 2026");
  expect(eventLabel({ year: 2026, month: 11, official: true })).toBe(
    "Jornada 11 · Liga 2026",
  );
});
