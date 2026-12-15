import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./options";
import { eventReturnPath } from "./return-path";
import { resolveActor } from "./service";

export async function currentActor() {
  const session = await getServerSession(authOptions());
  return session?.claims ? resolveActor(session.claims) : null;
}

export async function requireSession(returnTo?: string) {
  const session = await getServerSession(authOptions());
  const claims = session?.claims;
  const actor = claims ? await resolveActor(claims) : null;
  if (!claims || !actor)
    redirect(
      returnTo
        ? `/ingresar?returnTo=${encodeURIComponent(eventReturnPath(returnTo))}`
        : "/ingresar",
    );
  return { claims, actor };
}

export async function requireActor(returnTo?: string) {
  return (await requireSession(returnTo)).actor;
}

export async function requireAdmin() {
  const actor = await requireActor();
  if (actor.role !== "admin") redirect("/mi-cuenta");
  return actor;
}
