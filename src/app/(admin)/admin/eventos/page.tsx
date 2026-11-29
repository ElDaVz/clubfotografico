import { requireAdmin } from "../../../../modules/authentication/session";
import { listEvents } from "../../../../modules/competitions/service";
import {
  lastTuesday,
  localStart,
} from "../../../../modules/competitions/rules";
import { AdminEventList } from "../../../../components/admin-event-list";
import { EventForm } from "../../../../components/event-form";

export const dynamic = "force-dynamic";
export default async function AdminEvents() {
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
  return (
    <>
      <p className="eyebrow">Administración · Salones mensuales</p>
      <h1>Competencias del club</h1>
      <p className="muted">
        Prepara el calendario, configura las cuatro divisiones y anuncia cada
        encuentro cuando esté listo.
      </p>
      <AdminEventList events={await listEvents(actor, true)} />
      <section id="crear-evento">
        <EventForm defaultYear={year} defaultMonth={month} />
      </section>
    </>
  );
}
