import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, database } from "../../src/shared/db";
import {
  accounts,
  audit,
  eventDivisions,
  events,
  members,
  judgingEvents,
} from "../../src/shared/db/schema";
import { hashPassword } from "../../src/modules/authentication/password";
import type { Claims } from "../../src/modules/authentication/service";
import {
  announceEvent,
  selectOfficialEvent,
  publicEvents,
  renameEvent,
  createEvent,
  deleteDraft,
  eventDetails,
  listEvents,
  rescheduleEvent,
  updateDraft,
} from "../../src/modules/competitions/service";
import {
  divisions,
  lastTuesday,
  parseStart,
} from "../../src/modules/competitions/rules";
import { prepareTestDatabase, resetTestDatabase } from "../database";

let admin: Claims;
let member: Claims;
let hash: string;
const year = new Date().getUTCFullYear() + 2;
function draft(month = 1) {
  return {
    title: "Miradas del club",
    year,
    month,
    startsAt: `${lastTuesday(year, month)}T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: `Temática ${division}`,
      category: "bw",
    })),
  };
}
beforeAll(async () => {
  await prepareTestDatabase();
  hash = await hashPassword("contraseña sintética para integración");
});
beforeEach(async () => {
  await resetTestDatabase();
  const [account] = await database()
    .insert(accounts)
    .values({ username: "admin.events", passwordHash: hash, role: "admin" })
    .returning();
  const [roster] = await database()
    .insert(members)
    .values({ name: "Persona de eventos", nameKey: "persona de eventos" })
    .returning();
  const [other] = await database()
    .insert(accounts)
    .values({
      username: "member.events",
      passwordHash: hash,
      role: "member",
      memberId: roster.id,
    })
    .returning();
  admin = { id: account.id, version: 1, issuedAt: Date.now() };
  member = { id: other.id, version: 1, issuedAt: Date.now() };
});
afterAll(closeDatabase);

describe("EVT transactional event management", () => {
  it("hides drafts and audits announcement once while exposing only safe member fields", async () => {
    const input = {
      ...draft(),
      startsAt: `${year}-02-01T18:00`,
    };
    const { id } = await createEvent(admin, input);
    expect(await listEvents(member)).toEqual([]);
    await expect(eventDetails(member, id)).rejects.toMatchObject({
      status: 404,
    });
    const before = await eventDetails(admin, id, true);
    expect(before.status).toBe("draft");
    expect(before.divisions.map((config) => config.division)).toEqual([
      ...divisions,
    ]);
    const results = await Promise.allSettled([
      announceEvent(admin, { id, revision: 1 }),
      announceEvent(admin, { id, revision: 1 }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const visible = await eventDetails(member, id);
    expect(visible.status).toBe("announced");
    expect(visible.revision).toBe(2);
    expect(visible).not.toHaveProperty("reason");
    expect(visible).not.toHaveProperty("createdBy");
    expect(visible.scheduleChanged).toBe(false);
    const log = await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "event.announced"));
    expect(log).toHaveLength(1);
    expect(log[0].actorId).toBe(admin.id);
  });

  it("requires explicit review for duplicate periods even during concurrent creation and rejects December", async () => {
    const results = await Promise.allSettled([
      createEvent(admin, draft()),
      createEvent(admin, draft()),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(await listEvents(admin, true)).toHaveLength(1);
    await expect(createEvent(admin, { ...draft(), month: 12 })).rejects.toThrow(
      /noviembre/,
    );
    const first = (await listEvents(admin, true))[0];
    const second = await createEvent(admin, draft(2));
    await expect(
      updateDraft(admin, {
        ...draft(),
        id: second.id,
        revision: 1,
        reason: "Mover el borrador al mes ocupado",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect((await eventDetails(admin, first.id, true)).revision).toBe(1);
  });

  it("requires admin eligibility for every read and mutation, including revoked admin sessions", async () => {
    const { id } = await createEvent(admin, draft());
    await expect(createEvent(member, draft(2))).rejects.toMatchObject({
      status: 403,
    });
    await expect(listEvents(member, true)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      updateDraft(member, { ...draft(), id, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      announceEvent(member, { id, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      rescheduleEvent(member, {
        id,
        revision: 1,
        startsAt: `${year}-02-01T18:00`,
        reason: "prueba",
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      listEvents({ ...member, id: randomUUID() }),
    ).rejects.toMatchObject({ status: 403 });
    await database()
      .update(accounts)
      .set({ credentialVersion: 2 })
      .where(eq(accounts.id, admin.id));
    await expect(
      announceEvent(admin, { id, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("saves incomplete drafts but cannot announce incomplete or expired schedules", async () => {
    const { id } = await createEvent(admin, {
      ...draft(),
      divisions: divisions.map((division) => ({
        division,
        theme: "",
        category: null,
      })),
    });
    await expect(announceEvent(admin, { id, revision: 1 })).rejects.toThrow(
      /Completa/,
    );
    expect((await eventDetails(admin, id, true)).revision).toBe(1);
    await database()
      .update(events)
      .set({ startsAt: new Date(0) })
      .where(eq(events.id, id));
    await updateDraft(admin, {
      ...draft(),
      id,
      revision: 1,
      reason: "Corregir el horario del borrador",
    });
    const fresh = await eventDetails(admin, id, true);
    expect(
      fresh.divisions.every(
        (config) => config.theme && config.category === "bw",
      ),
    ).toBe(true);
    await database()
      .update(events)
      .set({ startsAt: new Date(0) })
      .where(eq(events.id, id));
    await expect(announceEvent(admin, { id, revision: 2 })).rejects.toThrow(
      /futuro/,
    );
    expect(await listEvents(member)).toEqual([]);
  });

  it("rejects stale updates and serializes announcement against editing", async () => {
    const { id } = await createEvent(admin, draft());
    const results = await Promise.allSettled([
      announceEvent(admin, { id, revision: 1 }),
      updateDraft(admin, {
        ...draft(),
        id,
        revision: 1,
        divisions: draft().divisions.map((config) => ({
          ...config,
          theme: "Cambio concurrente",
        })),
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const current = await eventDetails(admin, id, true);
    expect(current.revision).toBe(2);
    await expect(
      updateDraft(admin, { ...draft(), id, revision: 1 }),
    ).rejects.toMatchObject({ status: 409 });
    if (current.status === "announced") {
      expect(current.divisions[0].theme).toBe("Temática Master");
      await expect(
        updateDraft(admin, { ...draft(), id, revision: 2 }),
      ).rejects.toThrow(/bloqueados/);
    } else expect(current.divisions[0].theme).toBe("Cambio concurrente");
  });

  it("reschedules with a private audited reason and retains the nominal month", async () => {
    const { id } = await createEvent(admin, draft());
    await announceEvent(admin, { id, revision: 1 });
    await expect(
      updateDraft(admin, { ...draft(), id, revision: 2 }),
    ).rejects.toThrow(/bloqueados/);
    const change = {
      id,
      revision: 2,
      startsAt: `${year}-02-15T19:00`,
      reason: "coordinación privada con el local",
    };
    await expect(
      rescheduleEvent(admin, { ...change, reason: " " }),
    ).rejects.toThrow(/Motivo/);
    await expect(
      rescheduleEvent(admin, { ...change, startsAt: "2020-01-01T18:00" }),
    ).rejects.toThrow(/futuro/);
    await rescheduleEvent(admin, change);
    const visible = await eventDetails(member, id);
    expect(visible.month).toBe(1);
    expect(visible.startsAt).toBe(`${year}-02-16T01:00:00.000Z`);
    expect(visible.scheduleChanged).toBe(true);
    expect(JSON.stringify(visible)).not.toContain(change.reason);
    const logs = await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "event.rescheduled"));
    expect(logs[0].metadata.reason).toBe(change.reason);
    expect(logs[0].metadata.previousStartsAt).toBe(
      parseStart(draft().startsAt).toISOString(),
    );
  });

  it("uses database time to close events and prevents late rescheduling without altering history", async () => {
    const { id } = await createEvent(admin, draft());
    await announceEvent(admin, { id, revision: 1 });
    await database().execute(
      sql`UPDATE events SET starts_at = clock_timestamp() WHERE id = ${id}::uuid`,
    );
    expect((await eventDetails(member, id)).status).toBe("closed");
    await expect(
      rescheduleEvent(admin, {
        id,
        revision: 2,
        startsAt: `${year}-02-01T18:00`,
        reason: "Intento de reapertura",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect((await eventDetails(admin, id, true)).revision).toBe(2);
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "event.rescheduled")),
    ).toHaveLength(0);
  });
});

describe("EVT-17 initial schedule baseline", () => {
  it("creates default and alternative schedules without reasons, but requires one for saved schedule changes", async () => {
    const first = await createEvent(admin, draft());
    const alternate = { ...draft(2), startsAt: `${year}-02-01T19:00` };
    const second = await createEvent(admin, alternate);
    for (const id of [first.id, second.id])
      expect((await eventDetails(admin, id, true)).scheduleChanged).toBe(false);
    const created = await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "event.created"));
    expect(created).toHaveLength(2);
    for (const row of created)
      expect(row.metadata).not.toHaveProperty("reason");
    await updateDraft(admin, {
      ...alternate,
      id: second.id,
      revision: 1,
      divisions: alternate.divisions.map((config) => ({
        ...config,
        theme: "Nueva temática",
      })),
    });
    expect((await eventDetails(admin, second.id, true)).scheduleChanged).toBe(
      false,
    );
    const change = {
      ...alternate,
      id: second.id,
      revision: 2,
      startsAt: `${year}-02-02T19:00`,
    };
    await expect(updateDraft(admin, change)).rejects.toThrow(/Motivo/);
    expect((await eventDetails(admin, second.id, true)).revision).toBe(2);
    await updateDraft(admin, {
      ...change,
      reason: "Cambio de horario guardado",
    });
    expect((await eventDetails(admin, second.id, true)).scheduleChanged).toBe(
      true,
    );
  });
});

describe("EVT-18 draft deletion", () => {
  it("deletes draft/configurations atomically, preserves audit and frees the period without duplicate deletion records", async () => {
    const { id } = await createEvent(admin, draft());
    await updateDraft(admin, { ...draft(), id, revision: 1 });
    await deleteDraft(admin, { id, revision: 2 });
    await expect(eventDetails(admin, id, true)).rejects.toMatchObject({
      status: 404,
    });
    expect(
      await database()
        .select()
        .from(eventDivisions)
        .where(eq(eventDivisions.eventId, id)),
    ).toEqual([]);
    const history = await database()
      .select()
      .from(audit)
      .where(eq(audit.targetId, id));
    expect(history.map((row) => row.action).sort()).toEqual([
      "event.created",
      "event.deleted",
      "event.draft_updated",
    ]);
    const deletion = history.find((row) => row.action === "event.deleted")!;
    expect(deletion.actorId).toBe(admin.id);
    expect(deletion.metadata).toMatchObject({
      year,
      month: 1,
      revision: 2,
      startsAt: parseStart(draft().startsAt).toISOString(),
    });
    await expect(deleteDraft(admin, { id, revision: 2 })).rejects.toMatchObject(
      { status: 404 },
    );
    const recreated = await createEvent(admin, draft());
    expect(recreated.id).not.toBe(id);
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "event.deleted")),
    ).toHaveLength(1);
  });
  it("rejects members, stale revisions, revoked administrators and announced/closed events", async () => {
    const { id } = await createEvent(admin, draft());
    await expect(
      deleteDraft(member, { id, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      deleteDraft({ ...admin, version: 0 }, { id, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deleteDraft(admin, { id, revision: 2 })).rejects.toMatchObject(
      { status: 409 },
    );
    await announceEvent(admin, { id, revision: 1 });
    await expect(deleteDraft(admin, { id, revision: 2 })).rejects.toMatchObject(
      { status: 409 },
    );
    await database().execute(
      sql`UPDATE events SET starts_at = clock_timestamp() WHERE id = ${id}::uuid`,
    );
    expect((await eventDetails(admin, id, true)).status).toBe("closed");
    await expect(deleteDraft(admin, { id, revision: 2 })).rejects.toMatchObject(
      { status: 409 },
    );
    expect(
      await database()
        .select()
        .from(eventDivisions)
        .where(eq(eventDivisions.eventId, id)),
    ).toHaveLength(4);
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "event.deleted")),
    ).toEqual([]);
  });
  it("serializes announcement and deletion so exactly one succeeds", async () => {
    const { id } = await createEvent(admin, draft());
    const results = await Promise.allSettled([
      announceEvent(admin, { id, revision: 1 }),
      deleteDraft(admin, { id, revision: 1 }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const remaining = await listEvents(admin, true);
    const history = await database()
      .select()
      .from(audit)
      .where(eq(audit.targetId, id));
    if (remaining.length) {
      expect(remaining[0].status).toBe("announced");
      expect(
        history.filter((row) => row.action === "event.announced"),
      ).toHaveLength(1);
      expect(
        history.filter((row) => row.action === "event.deleted"),
      ).toHaveLength(0);
    } else {
      expect(
        history.filter((row) => row.action === "event.deleted"),
      ).toHaveLength(1);
      expect(
        history.filter((row) => row.action === "event.announced"),
      ).toHaveLength(0);
    }
  });
  it("rolls back the deletion audit and division removal if the event delete fails", async () => {
    const { id } = await createEvent(admin, draft());
    await database().execute(
      sql`CREATE TABLE test_event_delete_guard (event_id uuid REFERENCES events(id))`,
    );
    try {
      await database().execute(
        sql`INSERT INTO test_event_delete_guard (event_id) VALUES (${id}::uuid)`,
      );
      await expect(deleteDraft(admin, { id, revision: 1 })).rejects.toThrow();
      expect((await eventDetails(admin, id, true)).revision).toBe(1);
      expect(
        await database()
          .select()
          .from(eventDivisions)
          .where(eq(eventDivisions.eventId, id)),
      ).toHaveLength(4);
      expect(
        await database()
          .select()
          .from(audit)
          .where(eq(audit.action, "event.deleted")),
      ).toEqual([]);
    } finally {
      await database().execute(sql`DROP TABLE test_event_delete_guard`);
    }
  });
});

it("EVT-23 requires an explicit title and EVT-24 renames announced/closed events without changing their rules", async () => {
  await expect(createEvent(admin, { ...draft(), title: " " })).rejects.toThrow(
    "Título",
  );
  await expect(
    createEvent(admin, { ...draft(), title: "x".repeat(121) }),
  ).rejects.toThrow("Título");
  const event = await createEvent(admin, {
    ...draft(),
    title: "  Miradas de Xela  ",
  });
  await announceEvent(admin, { id: event.id, revision: 1 });
  const before = await eventDetails(member, event.id);
  expect(before.title).toBe("Miradas de Xela");
  await renameEvent(admin, {
    id: event.id,
    revision: 2,
    title: "Retratos de nuestra ciudad",
  });
  const after = await eventDetails(member, event.id);
  expect(after).toEqual({
    ...before,
    title: "Retratos de nuestra ciudad",
    revision: 3,
  });
  await expect(
    renameEvent(member, { id: event.id, revision: 3, title: "No autorizado" }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    renameEvent(admin, { id: event.id, revision: 2, title: "Desactualizado" }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    renameEvent(admin, { id: event.id, revision: 3, title: " " }),
  ).rejects.toMatchObject({ status: 400 });
  await database()
    .update(events)
    .set({
      announcedAt: new Date(Date.now() - 120000),
      startsAt: new Date(Date.now() - 60000),
    })
    .where(eq(events.id, event.id));
  await renameEvent(admin, {
    id: event.id,
    revision: 3,
    title: "Encuentro histórico",
  });
  expect(await eventDetails(member, event.id)).toMatchObject({
    title: "Encuentro histórico",
    status: "closed",
    revision: 4,
  });
  const renames = await database()
    .select()
    .from(audit)
    .where(eq(audit.action, "event.renamed"));
  expect(renames).toHaveLength(2);
  expect(renames[0]).toMatchObject({
    actorId: admin.id,
    metadata: {
      previousTitle: "Miradas de Xela",
      title: "Retratos de nuestra ciudad",
      revision: 3,
    },
  });
});
it("EVT-23 keeps legacy events readable and requires a title before announcement", async () => {
  const event = await createEvent(admin, draft());
  await database()
    .update(events)
    .set({ title: null })
    .where(eq(events.id, event.id));
  expect(await eventDetails(admin, event.id, true)).toMatchObject({
    title: null,
  });
  await expect(
    announceEvent(admin, { id: event.id, revision: 1 }),
  ).rejects.toThrow("título");
  await renameEvent(admin, {
    id: event.id,
    revision: 1,
    title: "Nuevo nombre",
  });
  await announceEvent(admin, { id: event.id, revision: 2 });
  expect(await eventDetails(member, event.id)).toMatchObject({
    title: "Nuevo nombre",
    status: "announced",
  });
});

describe("EVT-26 official monthly selection", () => {
  it("keeps independent results, rejects unreviewed/stale choices and replaces the official event with audit", async () => {
    const first = await createEvent(admin, draft());
    const review = {
      reviewedOfficialId: first.id,
      reviewedOfficialRevision: 1,
    };
    await expect(
      createEvent(admin, { ...draft(), periodChoice: "keep" }),
    ).rejects.toMatchObject({ status: 409 });
    const second = await createEvent(admin, {
      ...draft(),
      ...review,
      periodChoice: "keep",
    });
    expect((await eventDetails(admin, second.id, true)).official).toBe(false);
    await expect(
      selectOfficialEvent(member, { id: second.id, revision: 1, ...review }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      selectOfficialEvent(admin, {
        id: second.id,
        revision: 1,
        ...review,
        reviewedOfficialRevision: 2,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await selectOfficialEvent(admin, { id: second.id, revision: 1, ...review });
    expect(
      (await listEvents(admin, true))
        .filter((event) => event.official)
        .map((event) => event.id),
    ).toEqual([second.id]);
    expect((await eventDetails(admin, first.id, true)).revision).toBe(2);
    const log = await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "event.official_selected"));
    expect(log[0].metadata.previousId).toBe(first.id);
  });
  it("serializes concurrent replacements against the reviewed official revision", async () => {
    const first = await createEvent(admin, draft());
    const input = {
      ...draft(),
      periodChoice: "replace",
      reviewedOfficialId: first.id,
      reviewedOfficialRevision: 1,
    };
    const results = await Promise.allSettled([
      createEvent(admin, input),
      createEvent(admin, input),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      (await listEvents(admin, true)).filter((event) => event.official),
    ).toHaveLength(1);
  });
  it.each(["old", "new"])(
    "blocks replacement when %s competition judging has started",
    async (started) => {
      const first = await createEvent(admin, draft());
      const second = await createEvent(admin, {
        ...draft(),
        periodChoice: "keep",
        reviewedOfficialId: first.id,
        reviewedOfficialRevision: 1,
      });
      await database()
        .insert(judgingEvents)
        .values({
          eventId: started === "old" ? first.id : second.id,
          state: "active",
        });
      await expect(
        selectOfficialEvent(admin, {
          id: second.id,
          revision: 1,
          reviewedOfficialId: first.id,
          reviewedOfficialRevision: 1,
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect((await eventDetails(admin, first.id, true)).official).toBe(true);
    },
  );
});
it("PUB-34 publishes only informational event fields after announcement", async () => {
  const { id } = await createEvent(admin, {
    ...draft(),
    description: "Encuentro abierto",
    location: "Quetzaltenango",
  });
  expect(await publicEvents(id)).toEqual([]);
  await announceEvent(admin, { id, revision: 1 });
  const [event] = await publicEvents(id);
  expect(event).toMatchObject({
    id,
    description: "Encuentro abierto",
    location: "Quetzaltenango",
    official: true,
  });
  expect(Object.keys(event).sort()).toEqual(
    [
      "id",
      "title",
      "startsAt",
      "year",
      "month",
      "description",
      "location",
      "bannerId",
      "official",
    ].sort(),
  );
});
