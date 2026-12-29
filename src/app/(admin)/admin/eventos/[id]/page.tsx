import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../../../../../modules/authentication/session";
import { eventDetails } from "../../../../../modules/competitions/service";
import {
  categoryLabels,
  eventLabel,
  formatStart,
  statusLabels,
} from "../../../../../modules/competitions/rules";
import { AdminEventActions } from "../../../../../components/admin-event-actions";
import { DeleteEventDialog } from "../../../../../components/delete-event-dialog";
import { ActionIcon } from "../../../../../components/action-icon";
import { AppError } from "../../../../../shared/errors";
import { AdminEventCollection } from "../../../../../components/admin-event-collection";
import { AnnualCandidates } from "../../../../../components/annual-candidates";
import { annualReadiness } from "../../../../../modules/awards/annual";
import { database } from "../../../../../shared/db";
import { listSubmissions } from "../../../../../modules/competitions/submissions";
import { listMembers } from "../../../../../modules/membership/service";
import { storageConfigured } from "../../../../../modules/media/storage";
import { eventPublicationStatus } from "../../../../../modules/publishing/service";
import {
  dashboardStage,
  dashboardStages,
} from "../../../../../modules/competitions/presentation";
import styles from "../../../../../components/admin-events.module.css";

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
  const isAnnual = event.kind === "annual";
  const [photos, owners, publication, annualInfo] = await Promise.all([
    !isAnnual && event.announcedAt
      ? listSubmissions(actor, id)
      : Promise.resolve([]),
    !isAnnual && event.announcedAt ? listMembers(actor) : Promise.resolve([]),
    eventPublicationStatus(actor, id),
    isAnnual
      ? annualReadiness(database(), event.seasonYear ?? event.year)
      : Promise.resolve(null),
  ]);
  const annualCandidates = annualInfo
    ? [
        ...annualInfo.masterShot,
        ...annualInfo.annualColor,
        ...annualInfo.annualBw,
      ]
    : [];
  const stage = dashboardStage(event, publication.published);
  const status = publication.published
    ? publication.current
      ? "Publicada"
      : "Publicada anteriormente"
    : event.judgingState === "finished"
      ? "Finalizada"
      : event.judgingState === "active"
        ? "En juzgamiento"
        : statusLabels[event.status];
  return (
    <div className={styles.shell}>
      <Link
        className={styles.button}
        style={{ justifySelf: "start" }}
        href="/admin/eventos"
      >
        <ActionIcon name="previous" />
        Volver a competencias
      </Link>
      <header className={styles.hero} data-image={Boolean(event.bannerId)}>
        {event.bannerId && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/events/${event.id}/banner?r=${event.revision}`}
              alt={`Banner de ${event.title ?? "la competencia"}`}
            />
          </>
        )}
        <div className={styles.heroContent}>
          <span className={styles.badge}>
            <ActionIcon
              name={event.status === "closed" ? "lock" : "calendar"}
            />
            {status}
          </span>
          <h1>{event.title ?? "Evento sin título"}</h1>
          <p>
            {eventLabel(event)} · {formatStart(event.startsAt)} · Guatemala
          </p>
        </div>
        <div className={styles.actions}>
          <AdminEventActions
            key={`edit-${event.id}`}
            event={event}
            action={event.status === "draft" ? "draft" : "title"}
          />
        </div>
      </header>
      {carga === "fallida" && (
        <p role="alert">
          El borrador se guardó, pero el banner no pudo cargarse. Revisa el
          almacenamiento y selecciona el archivo otra vez.
        </p>
      )}
      {event.description && <p>{event.description}</p>}
      {event.location && <p>Lugar o enlace: {event.location}</p>}
      <AdminEventCollection
        key={event.id}
        event={event}
        initial={photos}
        owners={owners.map(({ id, name, division, active }) => ({
          id,
          name,
          division,
          active,
        }))}
        enabled={storageConfigured()}
      >
        <section className={styles.card} aria-labelledby="event-schedule-title">
          <div className={styles.toolbar}>
            <div>
              <h2 id="event-schedule-title">
                Encuentro y cierre de convocatoria
              </h2>
              <p className="muted">
                {event.announcedAt
                  ? `Anunciado el ${formatStart(event.announcedAt)}`
                  : "Borrador privado"}{" "}
                · Hora de Guatemala
              </p>
            </div>
            <span className={styles.badge}>{statusLabels[event.status]}</span>
          </div>
          <ol className={styles.stages} aria-label="Progreso del evento">
            {dashboardStages.map((label, index) => (
              <li
                key={label}
                aria-current={index === stage ? "step" : undefined}
                data-complete={index < stage}
              >
                <span>
                  {index < stage ? <ActionIcon name="check" /> : index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
          {event.scheduleChanged && (
            <p>
              Fecha u hora actualizada. Consulta el horario vigente antes del
              encuentro.
            </p>
          )}
          {event.status === "closed" && (
            <p className={styles.notice}>
              <ActionIcon name="lock" />
              La convocatoria cerró. El horario, las temáticas y las categorías
              ya no pueden modificarse. El cierre no indica que la evaluación
              haya terminado.
            </p>
          )}
          <div className={styles.actions}>
            {((!isAnnual && event.status === "closed") ||
              (isAnnual && event.judgingState === "finished")) && (
              <Link
                className={styles.secondary}
                href={`/admin/eventos/${id}/publicacion`}
              >
                <ActionIcon name="globe" />
                {isAnnual
                  ? "Publicar resultados anuales"
                  : "Revisar publicación de resultados"}
              </Link>
            )}
            {event.announcedAt && (
              <Link
                className={styles.button}
                href={`/admin/eventos/${id}/juzgamiento`}
              >
                <ActionIcon name="play" />
                Abrir modo evento
              </Link>
            )}
            {event.status === "announced" && (
              <AdminEventActions
                key={event.revision}
                event={event}
                action="reschedule"
              />
            )}
          </div>
        </section>
        {isAnnual ? (
          <AnnualCandidates
            candidates={annualCandidates}
            title="Fotografías clasificadas"
            emptyMessage="No hay fotografías clasificadas para esta temporada."
            showMember
          />
        ) : (
          <section aria-labelledby="division-themes-title">
            <h2 id="division-themes-title">Temáticas por división</h2>
            <div className={styles.themes}>
              {event.divisions.map((config) => (
                <article
                  key={config.division}
                  className={styles.card}
                  aria-label={`División ${config.division}`}
                >
                  <span className={styles.badge}>
                    <ActionIcon
                      name={event.status === "draft" ? "edit" : "lock"}
                    />
                    División {config.division}
                  </span>
                  <h3>{config.theme || "Temática pendiente"}</h3>
                  <p>
                    {config.category
                      ? categoryLabels[config.category]
                      : "Categoría pendiente"}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </AdminEventCollection>
      {event.status === "draft" && (
        <DeleteEventDialog key={`delete-${event.revision}`} event={event} />
      )}
    </div>
  );
}
