import { desc, inArray } from "drizzle-orm";
import { assertAdmin, type Claims } from "../modules/authentication/service";
import { database } from "./db";
import { audit } from "./db/schema";
import {
  activityCategory,
  activityKind,
  activityLabels,
  relativeActivityTime,
  type ActivityCategory,
} from "./activity-presentation";

export async function recentActivity(
  claims: Claims,
  filter: ActivityCategory = "todo",
) {
  await assertAdmin(claims);
  const category = activityCategory(filter);
  const actions = Object.keys(activityLabels).filter(
    (action) => category === "todo" || activityKind(action) === category,
  );
  const rows = await database()
    .select({ id: audit.id, action: audit.action, createdAt: audit.createdAt })
    .from(audit)
    .where(inArray(audit.action, actions))
    .orderBy(desc(audit.createdAt), desc(audit.id))
    .limit(5);
  const now = Date.now();
  return rows.map((row) => ({
    id: row.id,
    category: activityKind(row.action),
    label: activityLabels[row.action],
    createdAt: row.createdAt.toISOString(),
    relativeTime: relativeActivityTime(row.createdAt.toISOString(), now),
  }));
}
