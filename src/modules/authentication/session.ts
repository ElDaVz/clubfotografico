import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./options";
import { resolveActor } from "./service";

export async function currentActor() {
  const session = await getServerSession(authOptions());
  return session?.claims ? resolveActor(session.claims) : null;
}

export async function requireActor() {
  const actor = await currentActor();
  if (!actor) redirect("/ingresar");
  return actor;
}

export async function requireAdmin() {
  const actor = await requireActor();
  if (actor.role !== "admin") redirect("/mi-cuenta");
  return actor;
}
