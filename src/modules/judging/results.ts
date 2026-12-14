import { and, eq, asc } from "drizzle-orm";
import type { Connection } from "../../shared/db";
import { judgingEvents, judgingRounds, judgeVotes } from "./schema";

// Standings supplies a posted photo after author authorization. Never select vote identities/scores.
export async function authorComments(
  connection: Connection,
  eventId: string,
  entryId: string,
) {
  const [event] = await connection
    .select({ state: judgingEvents.state })
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  if (event?.state !== "finished") return null;
  const rows = await connection
    .select({
      number: judgingRounds.number,
      plan: judgingRounds.plan,
      comment: judgeVotes.comment,
    })
    .from(judgeVotes)
    .innerJoin(judgingRounds, eq(judgingRounds.id, judgeVotes.roundId))
    .where(
      and(eq(judgingRounds.eventId, eventId), eq(judgeVotes.entryId, entryId)),
    )
    .orderBy(asc(judgingRounds.number), asc(judgeVotes.comment));
  const groups = new Map<
    number,
    {
      round: number;
      kind: "elimination" | "placement" | "tie";
      comments: string[];
    }
  >();
  for (const row of rows) {
    if (!row.comment.trim()) continue;
    const group = groups.get(row.number) ?? {
      round: row.number,
      kind: row.plan.kind,
      comments: [],
    };
    group.comments.push(row.comment);
    groups.set(row.number, group);
  }
  return [...groups.values()];
}

export async function judgingResult(connection: Connection, eventId: string) {
  const [source] = await connection
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  return source ?? null;
}
export async function finishedJudging(connection: Connection) {
  return connection
    .select({
      eventId: judgingEvents.eventId,
      revision: judgingEvents.revision,
    })
    .from(judgingEvents)
    .where(eq(judgingEvents.state, "finished"));
}
