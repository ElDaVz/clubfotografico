import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActor } from "../../../../../modules/authentication/session";
import { eventDetails } from "../../../../../modules/competitions/service";
import { periodLabel } from "../../../../../modules/competitions/rules";
import {
  EventForm,
  RescheduleForm,
} from "../../../../../components/event-form";
import { EventSummary } from "../../../../../components/event-summary";
import { AppError } from "../../../../../shared/errors";

export const dynamic = "force-dynamic";
export default async function AdminEvent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  if (actor.role !== "admin") redirect("/mi-cuenta");
  const { id } = await params;
  const event = await eventDetails(actor, id, true).catch((error) => {
    if (
      error instanceof AppError &&
      (error.status === 404 || error.status === 400)
    )
      notFound();
    throw error;
  });
  return (
    <>
      <Link href="/admin/eventos">Volver a competencias</Link>
      <p className="eyebrow">Administración · Revisión {event.revision}</p>
      <h1>Competencia de {periodLabel(event.year, event.month)}</h1>
      <EventSummary event={event} />
      {event.status === "draft" && (
        <EventForm
          key={event.revision}
          event={event}
          defaultYear={event.year}
          defaultMonth={event.month}
        />
      )}
      {event.status === "announced" && (
        <RescheduleForm key={event.revision} event={event} />
      )}
      {event.status === "closed" && (
        <p className="panel">
          La convocatoria cerró. El horario, las temáticas y las categorías ya
          no pueden modificarse.
        </p>
      )}
    </>
  );
}
