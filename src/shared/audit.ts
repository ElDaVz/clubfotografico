import type { Transaction } from "./db";
import { audit } from "./db/schema";

export async function recordAudit(
  tx: Transaction,
  actorId: string | null,
  action: string,
  targetId: string,
  metadata: Record<string, string | boolean | number> = {},
) {
  await tx.insert(audit).values({ actorId, action, targetId, metadata });
}
