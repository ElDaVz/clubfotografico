import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { Transaction } from "../../shared/db";
import { recordAudit } from "../../shared/audit";
import { AppError } from "../../shared/errors";
import { members } from "../membership/schema";
import { judgingResult } from "../judging/results";
import { podiumLimit } from "../judging/rules";
import { leagueEventFacts } from "../competitions/results";
import { leaguePostings, leaguePhotos, pointMovements } from "./schema";
import { PLACE_POINTS, POINT_RULE_VERSION } from "./rules";
import { readMonthlyAward } from "../awards/monthly";

export async function previewPosting(tx: Transaction, eventId: string) {
  const result = await judgingResult(tx, eventId);
  const facts = await leagueEventFacts(tx, eventId);
  if (
    !facts ||
    !facts.event.official ||
    !result ||
    result.state !== "finished" ||
    !["Master", "A", "B", "C"].every((d) => result.completed.includes(d))
  )
    throw new AppError(
      "El encuentro debe pertenecer a la liga y tener sus cuatro divisiones finalizadas.",
      409,
    );
  const ids = new Set(result.snapshot.map((photo) => photo.id));
  const places = new Map<string, number>();
  const awarded = new Set<string>();
  if (ids.size !== result.snapshot.length)
    throw new AppError("El historial contiene fotografías duplicadas.", 409);
  for (const placement of result.placements) {
    const photo = result.snapshot.find((p) => p.id === placement.id);
    const key = `${placement.division}-${placement.place}`;
    if (
      !photo ||
      photo.division !== placement.division ||
      places.has(placement.id) ||
      awarded.has(key) ||
      !Number.isInteger(placement.place) ||
      placement.place < 1 ||
      placement.place > podiumLimit(placement.division)
    )
      throw new AppError("Los puestos históricos requieren revisión.", 409);
    places.set(placement.id, placement.place);
    awarded.add(key);
  }
  const photos = result.snapshot.map((photo) => {
    const entry = facts.photos.find((e) => e.id === photo.id);
    const category = facts.divisions.find(
      (d) => d.division === photo.division,
    )?.category;
    if (
      !entry ||
      entry.division !== photo.division ||
      entry.mediaId !== photo.mediaId ||
      !category
    )
      throw new AppError(
        "Falta la identidad o categoría de una fotografía histórica. Revisa el evento.",
        409,
      );
    const place = places.get(photo.id) ?? null;
    return {
      id: entry.id,
      eventId,
      memberId: entry.memberId,
      title: photo.title,
      division: photo.division,
      category,
      year: facts.event.year,
      month: facts.event.month,
      place,
      participation: 1,
      placement: place ? PLACE_POINTS[place] : 0,
    };
  });
  const monthly = await readMonthlyAward(tx, eventId);
  if (
    monthly &&
    (!monthly.winnerId ||
      !photos.some((p) => p.id === monthly.winnerId && p.place === 1))
  )
    throw new AppError("Foto del mes requiere una ganadora válida.", 409);
  // Every nonempty completed division must have exactly the available top places.
  for (const division of ["Master", "A", "B", "C"]) {
    const count = Math.min(
      podiumLimit(division),
      photos.filter((p) => p.division === division).length,
    );
    for (let place = 1; place <= count; place++)
      if (!awarded.has(`${division}-${place}`))
        throw new AppError("El historial tiene puestos pendientes.", 409);
  }
  const ownerIds = [...new Set(photos.map((photo) => photo.memberId))];
  const owners = ownerIds.length
    ? await tx
        .select({ id: members.id, name: members.name })
        .from(members)
        .where(inArray(members.id, ownerIds))
    : [];
  return {
    names: Object.fromEntries(owners.map((owner) => [owner.id, owner.name])),
    eventId,
    title: facts.event.title,
    year: facts.event.year,
    month: facts.event.month,
    revision: result.revision,
    photos,
    participation: photos.length,
    placement: photos.reduce((sum, p) => sum + p.placement, 0),
    monthlyWinnerId: monthly?.winnerId ?? null,
    monthlyBonus: monthly?.winnerId ? 5 : 0,
  };
}
// Caller owns the existing identity transaction; no nested transaction or judging mutation.
export async function postFinishedEvent(
  tx: Transaction,
  eventId: string,
  actorId: string,
  expectedRevision?: number,
) {
  const [posted] = await tx
    .select()
    .from(leaguePostings)
    .where(eq(leaguePostings.eventId, eventId));
  if (posted) return { eventId, alreadyPosted: true };
  const source = await previewPosting(tx, eventId);
  if (expectedRevision !== undefined && expectedRevision !== source.revision)
    throw new AppError("El resultado cambió. Revisa el cálculo de nuevo.", 409);
  await tx.insert(leaguePostings).values({
    eventId,
    actorId,
    sourceRevision: source.revision,
    ruleVersion: POINT_RULE_VERSION,
  });
  for (const photo of source.photos) {
    const { participation, placement, ...snapshot } = photo;
    await tx.insert(leaguePhotos).values(snapshot);
    await tx.insert(pointMovements).values({
      photoId: photo.id,
      operationId: randomUUID(),
      kind: "participation",
      delta: participation,
      actorId,
    });
    if (placement)
      await tx.insert(pointMovements).values({
        photoId: photo.id,
        operationId: randomUUID(),
        kind: "placement",
        delta: placement,
        actorId,
      });
    if (photo.id === source.monthlyWinnerId)
      await tx.insert(pointMovements).values({
        photoId: photo.id,
        operationId: randomUUID(),
        kind: "monthly",
        delta: 5,
        actorId,
      });
  }
  await recordAudit(tx, actorId, "standings.posted", eventId, {
    sourceRevision: source.revision,
    ruleVersion: POINT_RULE_VERSION,
    participation: source.participation,
    placement: source.placement,
    monthlyBonus: source.monthlyBonus,
  });
  return { eventId, alreadyPosted: false };
}
