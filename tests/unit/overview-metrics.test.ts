import { expect, it } from "vitest";
import { overviewMetrics } from "../../src/shared/overview-metrics";
import {
  activityCategory,
  activityKind,
  relativeActivityTime,
} from "../../src/shared/activity-presentation";

it("uses actual activation and membership totals, and counts only finished judging", () => {
  const metrics = overviewMetrics(
    [
      { active: true, activated: "account" },
      { active: true, activated: null },
      { active: false, activated: "inactive-account" },
    ],
    [
      { judgingState: null },
      { judgingState: "preparing" },
      { judgingState: "active" },
      { judgingState: "finished" },
    ],
  );
  expect(
    metrics.map(({ value, count, total }) => ({ value, count, total })),
  ).toEqual([
    { value: 3, count: 2, total: 3 },
    { value: 2, count: 2, total: 3 },
    { value: 1, count: 1, total: 3 },
    { value: 4, count: 1, total: 4 },
  ]);
  expect(metrics[0].percent).toBeCloseTo(200 / 3);
  expect(metrics[3].percent).toBe(25);
});
it("keeps empty and completely inactive rosters finite without inventing progress", () => {
  expect(
    overviewMetrics([], []).every(
      (metric) =>
        metric.value === 0 && metric.percent === 0 && metric.total === 0,
    ),
  ).toBe(true);
  const metrics = overviewMetrics(
    [{ active: false, activated: null }],
    [{ judgingState: "preparing" }],
  );
  expect(metrics.map((metric) => metric.percent)).toEqual([0, 0, 100, 0]);
});
it("accepts only known filter values and separates round/publication/account activity", () => {
  for (const value of [undefined, "", "invalid", ["rondas"], "__proto__"])
    expect(activityCategory(value)).toBe("todo");
  expect(activityCategory("rondas")).toBe("rondas");
  expect(activityKind("judging.round_decided")).toBe("rondas");
  expect(activityKind("judging.finished")).toBe("eventos");
  expect(activityKind("invitation.activation.redeemed")).toBe("cuentas");
  expect(activityKind("admin.disabled")).toBe("cuentas");
  expect(activityKind("results.published")).toBe("publicaciones");
});
it("formats relative dates without exposing machine timezone or showing future clock skew", () => {
  const now = Date.parse("2030-01-01T12:00:00Z");
  expect(relativeActivityTime("2030-01-01T11:00:00Z", now)).toBe("hace 1 hora");
  expect(relativeActivityTime("2030-01-01T12:01:00Z", now)).toBe(
    "Hace un momento",
  );
  expect(relativeActivityTime("2030-01-01T11:58:00Z", now)).toBe(
    "hace 2 minutos",
  );
});
