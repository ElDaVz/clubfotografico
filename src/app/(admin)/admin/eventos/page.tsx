import { requireAdmin } from "../../../../modules/authentication/session";
import { listEvents } from "../../../../modules/competitions/service";
import {
  lastTuesday,
  localStart,
} from "../../../../modules/competitions/rules";
import { AdminEventList } from "../../../../components/admin-event-list";
import { CreateEventDialog } from "../../../../components/create-event-dialog";

export const dynamic = "force-dynamic";
export default async function AdminEvents({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { eliminado } = await searchParams;
  const actor = await requireAdmin();
  const today = localStart(new Date()).slice(0, 10);
  let year = Number(today.slice(0, 4));
  let month = Number(today.slice(5, 7));
  if (month === 12) {
    year++;
    month = 1;
  } else if (lastTuesday(year, month) < today) {
    month++;
    if (month === 12) {
      year++;
      month = 1;
    }
  }
  const events = await listEvents(actor, true);
  return (
    <>
      <p className="eyebrow">Administración · Salones mensuales</p>
      <div className="toolbar">
        <h1>Competencias del club</h1>
        <CreateEventDialog
          defaultYear={year}
          defaultMonth={month}
          knownEvents={events}
        />
      </div>
      {eliminado === "1" && <p role="status">Borrador eliminado.</p>}
      <p className="muted">
        Prepara el calendario, configura las cuatro divisiones y anuncia cada
        encuentro cuando esté listo.
      </p>
      <AdminEventList events={events} />
    </>
  );
}
