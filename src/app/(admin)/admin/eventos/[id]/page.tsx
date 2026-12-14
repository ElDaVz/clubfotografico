import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../../../../../modules/authentication/session";
import { eventDetails } from "../../../../../modules/competitions/service";
import { eventLabel } from "../../../../../modules/competitions/rules";
import {
  EventForm,
  EventTitleForm,
  RescheduleForm,
} from "../../../../../components/event-form";
import { EventSummary } from "../../../../../components/event-summary";
import { DeleteEventDialog } from "../../../../../components/delete-event-dialog";
import { AppError } from "../../../../../shared/errors";

import { PhotoSubmissions } from "../../../../../components/photo-submissions";
import { listSubmissions } from "../../../../../modules/competitions/submissions";
import { listMembers } from "../../../../../modules/membership/service";
import { storageConfigured } from "../../../../../modules/media/storage";

export const dynamic = "force-dynamic";
export default async function AdminEvent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ carga?: string }>;
}) {
  const actor = await requireAdmin();
  const { id } = await params;
  const event = await eventDetails(actor, id, true).catch((error) => {
    if (
      error instanceof AppError &&
      (error.status === 404 || error.status === 400)
    )
      notFound();
    throw error;
  });
  const { carga } = await searchParams;
  return (
    <>
      <Link href="/admin/eventos">Volver a competencias</Link>
      <p className="eyebrow">Administración · Revisión {event.revision}</p>
      <p className="eyebrow">{eventLabel(event)}</p>
      <h1>{event.title ?? "Evento sin título"}</h1>
      {event.announcedAt && (
        <EventTitleForm key={`title-${event.revision}`} event={event} />
      )}
      {carga === "fallida" && (
        <p role="alert">
          El borrador se guardó, pero el banner no pudo cargarse. Revisa el
          almacenamiento y selecciona el archivo otra vez.
        </p>
      )}
      <EventSummary event={event} />
      {event.status === "closed" && (
        <p>
          <Link href={`/admin/eventos/${id}/publicacion`}>
            Revisar publicación de resultados →
          </Link>
        </p>
      )}
      {event.announcedAt && (
        <p>
          <Link href={`/admin/eventos/${id}/juzgamiento`}>
            Abrir modo evento →
          </Link>
        </p>
      )}
      {event.announcedAt && (
        <PhotoSubmissions
          event={event}
          initial={await listSubmissions(actor, id)}
          owners={(await listMembers(actor)).map(
            ({ id, name, division, active }) => ({
              id,
              name,
              division,
              active,
            }),
          )}
          enabled={storageConfigured()}
        />
      )}
      {event.status === "draft" && <EventForm key={event.id} event={event} />}
      {event.status === "draft" && (
        <DeleteEventDialog key={`delete-${event.revision}`} event={event} />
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
