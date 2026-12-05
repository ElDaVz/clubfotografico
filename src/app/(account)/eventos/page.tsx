import { requireActor } from "../../../modules/authentication/session";
import { listEvents } from "../../../modules/competitions/service";
import { EventList } from "../../../components/event-summary";

export const dynamic = "force-dynamic";
export default async function MemberEvents() {
  const actor = await requireActor();
  return (
    <>
      <p className="eyebrow">Calendario privado del club</p>
      <h1>Competencias anunciadas</h1>
      <p className="muted">
        Consulta las jornadas y encuentros del club y las temáticas de las
        cuatro divisiones. Todos los horarios corresponden a Guatemala.
      </p>
      <EventList events={await listEvents(actor)} />
    </>
  );
}
