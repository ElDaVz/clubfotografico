import { cookies } from "next/headers";
import { decode, encode } from "next-auth/jwt";
import { and, eq } from "drizzle-orm";
import { database, identityTransaction } from "../../shared/db";
import { AppError, text } from "../../shared/errors";
import { tokenHash } from "../authentication/credentials";
import { throttle } from "../authentication/throttle";
import { judgeAssignments, judgingEvents } from "./schema";

export const JUDGE_COOKIE = "club_judge";
export type JudgeClaims = { id: string; version: number };
export function normalizeName(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es");
}
export async function judgeLogin(
  input: Record<string, unknown>,
  source: string,
) {
  await throttle("judge-login-source", source, 60);
  const first = text(input.firstName, "Nombre", 100),
    last = text(input.lastName, "Apellido", 100);
  const code = text(input.code, "Código", 100);
  await throttle("judge-code", tokenHash(code), 10);
  const claims = await identityTransaction(async (tx) => {
    const [row] = await tx
      .select({ a: judgeAssignments, e: judgingEvents })
      .from(judgeAssignments)
      .innerJoin(
        judgingEvents,
        eq(judgeAssignments.eventId, judgingEvents.eventId),
      )
      .where(eq(judgeAssignments.codeHash, tokenHash(code)))
      .for("update");
    if (
      !row ||
      row.e.state === "finished" ||
      normalizeName(first) !== normalizeName(row.a.firstName) ||
      normalizeName(last) !== normalizeName(row.a.lastName)
    )
      throw new AppError("Nombre, apellido o código incorrectos.", 401);
    await tx
      .update(judgeAssignments)
      .set({ joinedAt: new Date() })
      .where(eq(judgeAssignments.id, row.a.id));
    return { id: row.a.id, version: row.a.version };
  });
  return encode({
    secret: process.env.NEXTAUTH_SECRET!,
    maxAge: 86400,
    token: { sub: claims.id, version: claims.version },
  });
}
export async function currentJudge(): Promise<JudgeClaims | null> {
  const value = (await cookies()).get(JUDGE_COOKIE)?.value;
  if (!value) return null;
  try {
    const token = await decode({
      secret: process.env.NEXTAUTH_SECRET!,
      token: value,
    });
    return token?.sub && typeof token.version === "number"
      ? { id: token.sub, version: token.version }
      : null;
  } catch {
    return null;
  }
}
export async function judgeEventId(claims: JudgeClaims) {
  const [row] = await database()
    .select({ eventId: judgeAssignments.eventId })
    .from(judgeAssignments)
    .where(
      and(
        eq(judgeAssignments.id, claims.id),
        eq(judgeAssignments.version, claims.version),
      ),
    );
  if (!row) throw new AppError("El acceso de juez venció.", 401);
  return row.eventId;
}
