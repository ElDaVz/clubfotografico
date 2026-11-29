import { redirect } from "next/navigation";
import { requireActor } from "../../../../modules/authentication/session";
import { listMembers } from "../../../../modules/membership/service";
import { Roster } from "../../../../components/roster";
import { Logout } from "../../../../components/logout";

export const dynamic = "force-dynamic";
export default async function MembersPage() {
  const actor = await requireActor();
  if (actor.role !== "admin") redirect("/mi-cuenta");
  return (
    <>
      <div className="toolbar">
        <h1>Socios del club</h1>
        <Logout />
      </div>
      <p className="muted">
        Administra el padrón y comparte invitaciones privadas. Las cuentas y el
        historial se conservan al desactivar una membresía.
      </p>
      <Roster members={await listMembers(actor)} />
    </>
  );
}
