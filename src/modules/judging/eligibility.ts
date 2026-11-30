import { and, inArray, ne } from "drizzle-orm";
import type { Transaction } from "../../shared/db";
import { judgingEvents, judgingRounds } from "./schema";

export async function judgingHasStarted(tx: Transaction, ids: string[]) {
  if (!ids.length) return false;
  const active = await tx
    .select({ id: judgingEvents.eventId })
    .from(judgingEvents)
    .where(
      and(
        inArray(judgingEvents.eventId, ids),
        ne(judgingEvents.state, "preparing"),
      ),
    )
    .limit(1);
  if (active.length) return true;
  const rounds = await tx
    .select({ id: judgingRounds.id })
    .from(judgingRounds)
    .where(inArray(judgingRounds.eventId, ids))
    .limit(1);
  return rounds.length > 0;
}
