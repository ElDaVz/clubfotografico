import { asc, eq } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Connection,
} from "../../shared/db";
import { recordAudit } from "../../shared/audit";
import { AppError, uuid } from "../../shared/errors";
import {
  assertAdmin,
  invalidateMemberAccess,
  type Claims,
} from "../authentication/service";
import { accounts } from "../authentication/schema";
import { members } from "./schema";
import {
  checkCapacity,
  memberName,
  nameKey,
  parseRoster,
  type ImportRow,
} from "./roster";

export async function listMembers(claims: Claims) {
  await assertAdmin(claims);
  return database()
    .select({
      id: members.id,
      name: members.name,
      division: members.division,
      active: members.active,
      activated: accounts.id,
      username: accounts.username,
    })
    .from(members)
    .leftJoin(accounts, eq(accounts.memberId, members.id))
    .orderBy(asc(members.name));
}

export async function createMember(claims: Claims, input: unknown) {
  const name = memberName(input);
  return identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [member] = await tx
      .insert(members)
      .values({ name, nameKey: nameKey(name), division: "C" })
      .returning();
    await recordAudit(tx, admin.id, "member.created", member.id);
    return member;
  });
}

export async function updateMember(
  claims: Claims,
  input: { id: unknown; name: unknown; active: unknown },
) {
  const id = uuid(input.id);
  const name = memberName(input.name);
  if (typeof input.active !== "boolean") throw new AppError("Estado inválido.");
  const active = input.active;
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [member] = await tx.select().from(members).where(eq(members.id, id));
    if (!member) throw new AppError("Socio no encontrado.", 404);
    if (active && !member.active) {
      const existing = await tx.select().from(members);
      checkCapacity(existing, [
        { name, nameKey: nameKey(name), division: member.division },
      ]);
    }
    await tx
      .update(members)
      .set({ name, nameKey: nameKey(name), active })
      .where(eq(members.id, id));
    if (!active && member.active) await invalidateMemberAccess(tx, id);
    await recordAudit(tx, admin.id, "member.updated", id, {
      previousName: member.name,
      name,
      previousActive: member.active,
      active,
    });
  });
}

async function validateImport(connection: Connection, rows: ImportRow[]) {
  const existing = await connection.select().from(members);
  const keys = new Set(existing.map((row) => row.nameKey));
  if (rows.some((row) => keys.has(row.nameKey)))
    throw new AppError(
      "Hay nombres que coinciden con el padrón. Revisa los duplicados antes de importar.",
      409,
    );
  checkCapacity(existing, rows);
}

export async function previewImport(claims: Claims, csv: unknown) {
  await assertAdmin(claims);
  const rows = parseRoster(csv);
  await validateImport(database(), rows);
  return rows;
}

export async function importMembers(claims: Claims, csv: unknown) {
  const rows = parseRoster(csv);
  return identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    await validateImport(tx, rows);
    const created = await tx
      .insert(members)
      .values(rows)
      .returning({ id: members.id });
    for (const member of created)
      await recordAudit(tx, admin.id, "member.imported", member.id);
    return { count: created.length };
  });
}
