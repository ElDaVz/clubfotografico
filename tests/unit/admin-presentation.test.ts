import { describe, expect, it } from "vitest";
import {
  filterMembers,
  membershipSummary,
} from "../../src/modules/membership/presentation";
import {
  dashboardEvent,
  dashboardStage,
  filterEvents,
  upcomingEvent,
} from "../../src/modules/competitions/presentation";
import type { EventView } from "../../src/modules/competitions/service";

const members = [
  {
    id: "1",
    name: "Ana López",
    division: "C" as const,
    active: true,
    activated: null,
    username: null,
  },
  {
    id: "2",
    name: "Bruno",
    division: "B" as const,
    active: true,
    activated: "account",
    username: "camara.bruno",
  },
  {
    id: "3",
    name: "Celia",
    division: "C" as const,
    active: false,
    activated: null,
    username: null,
  },
];
const defaults = { search: "", division: "", status: "", activation: "" };
const event = (
  id: string,
  status: EventView["status"],
  startsAt: string,
  year = 2030,
): EventView => ({
  id,
  title: "Miradas del club",
  official: true,
  kind: "league",
  seasonYear: year,
  jornada: 1,
  judgingState: null,
  description: "",
  location: "",
  bannerId: null,
  pendingBannerId: null,
  bannerError: "",
  status,
  startsAt,
  year,
  month: 1,
  revision: 1,
  announcedAt: status === "draft" ? null : "2026-01-01T00:00:00Z",
  scheduleChanged: false,
  divisions: [],
});
describe("PUB-28 and PUB-29 administrator reads", () => {
  it("excludes inactive members from pending activation while retaining membership counts", () => {
    expect(membershipSummary(members)).toEqual({
      total: 3,
      active: 2,
      inactive: 1,
      pending: 1,
    });
    expect(membershipSummary([])).toEqual({
      total: 0,
      active: 0,
      inactive: 0,
      pending: 0,
    });
  });
  it("combines search, division, membership and activation filters including usernames", () => {
    expect(
      filterMembers(members, {
        search: "  CAMARA.BRUNO ",
        division: "B",
        status: "active",
        activation: "activated",
      }),
    ).toEqual([members[1]]);
    expect(
      filterMembers(members, {
        ...defaults,
        division: "C",
        status: "active",
        activation: "pending",
      }),
    ).toEqual([members[0]]);
    expect(filterMembers(members, { ...defaults, search: "LÓPEZ" })).toEqual([
      members[0],
    ]);
    expect(filterMembers(members, { ...defaults, division: "A" })).toEqual([]);
    expect(
      filterMembers(members, {
        ...defaults,
        status: "inactive",
        activation: "pending",
      }),
    ).toEqual([members[2]]);
    expect(filterMembers(members, defaults)).toEqual(members);
  });
  it("selects the nearest announced event by actual start time without changing source order", () => {
    const events = [
      event("draft", "draft", "2027-01-01T00:00:00Z"),
      event("late", "announced", "2030-03-01T00:00:00Z"),
      event("closed", "closed", "2027-02-01T00:00:00Z"),
      event("nearest", "announced", "2030-02-01T00:00:00Z"),
    ];
    expect(upcomingEvent(events)?.id).toBe("nearest");
    expect(events.map((event) => event.id)).toEqual([
      "draft",
      "late",
      "closed",
      "nearest",
    ]);
    expect(upcomingEvent([events[0], events[2]])).toBeNull();
    expect(upcomingEvent([])).toBeNull();
  });
  it("combines nominal year and status independently of actual rescheduled date", () => {
    const events = [
      event("draft", "draft", "2031-01-01T00:00:00Z", 2030),
      event("announced", "announced", "2030-02-01T00:00:00Z", 2030),
      event("other-year", "draft", "2031-01-01T00:00:00Z", 2031),
    ];
    expect(filterEvents(events, "2030", "draft")).toEqual([events[0]]);
    expect(filterEvents(events, "2031", "closed")).toEqual([]);
    expect(filterEvents(events, "", "")).toEqual(events);
  });
});

describe("dashboard competition priority and stages", () => {
  const finished = {
    ...event("finished", "closed", "2028-01-01T00:00:00Z"),
    judgingState: "finished" as const,
  };
  const announced = event("announced", "announced", "2030-01-01T00:00:00Z");
  const pending = {
    ...event("pending", "closed", "2029-01-01T00:00:00Z"),
    judgingState: "preparing" as const,
  };
  const active = {
    ...event("active", "closed", "2029-02-01T00:00:00Z"),
    judgingState: "active" as const,
  };
  it("prioritizes live judging, pending judging, announced and then finished events", () => {
    const events = [finished, announced, pending, active];
    expect(dashboardEvent(events)?.event.id).toBe("active");
    expect(dashboardEvent(events.slice(0, 3))?.event.id).toBe("pending");
    expect(dashboardEvent(events.slice(0, 2))?.event.id).toBe("announced");
    expect(dashboardEvent([finished])?.event.id).toBe("finished");
    expect(events.map((item) => item.id)).toEqual([
      "finished",
      "announced",
      "pending",
      "active",
    ]);
    expect(
      dashboardEvent([event("draft", "draft", announced.startsAt)]),
    ).toBeNull();
    expect(dashboardEvent([])).toBeNull();
  });
  it("selects oldest waiting events and latest finished events with stable date ties", () => {
    const older = { ...pending, id: "older", startsAt: "2028-03-01T00:00:00Z" };
    expect(dashboardEvent([pending, older])?.event.id).toBe("older");
    const latest = {
      ...finished,
      id: "latest",
      startsAt: "2029-01-01T00:00:00Z",
    };
    expect(dashboardEvent([finished, latest])?.event.id).toBe("latest");
    const sameDate = { ...pending, id: "a" };
    expect(dashboardEvent([pending, sameDate])?.event.id).toBe("a");
    expect(dashboardEvent([sameDate, pending])?.event.id).toBe("a");
  });
  it("does not confuse panel preparation, submission closure, finalization or publication", () => {
    expect(
      dashboardStage(event("draft", "draft", announced.startsAt), false),
    ).toBe(0);
    expect(
      dashboardStage({ ...announced, judgingState: "preparing" }, false),
    ).toBe(1);
    expect(dashboardStage(pending, false)).toBe(2);
    expect(dashboardStage(active, false)).toBe(3);
    expect(dashboardStage(finished, false)).toBe(4);
    expect(dashboardStage(finished, true)).toBe(5);
  });
});
