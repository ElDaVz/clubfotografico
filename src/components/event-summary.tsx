import Link from "next/link";
import { PhotoInspection } from "./photo-inspection";
import type { EventView } from "../modules/competitions/service";
import {
  categoryLabels,
  formatStart,
  eventLabel,
  statusLabels,
} from "../modules/competitions/rules";
import styles from "./events.module.css";

export function EventList({
  events,
  administration = false,
}: {
  events: EventView[];
  administration?: boolean;
}) {
  return events.length ? (
    <ul className={styles.list}>
      {events.map((event) => (
        <li key={event.id}>
          <Link
            href={`${administration ? "/admin" : ""}/eventos/${event.id}`}
            className={styles.eventLink}
          >
            <span>
              <strong className={styles.period}>
                {event.title ?? "Evento sin título"}
              </strong>
              <span>
                {eventLabel(event)} ·{" "}
                {event.official ? "Cuenta para la liga" : "No suma a la liga"}
              </span>
              <span>{formatStart(event.startsAt)} · Guatemala</span>
            </span>
            <span className={styles.badge} data-status={event.status}>
              {statusLabels[event.status]}
            </span>
          </Link>
          {event.scheduleChanged && (
            <p className={styles.changed}>Fecha u hora actualizada</p>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <p className="panel">
      {administration
        ? "No hay competencias registradas. Prepara el primer borrador."
        : "Todavía no hay competencias anunciadas."}
    </p>
  );
}

export function EventSummary({ event }: { event: EventView }) {
  return (
    <>
      {event.bannerId && (
        <PhotoInspection
          photo={{
            id: event.bannerId,
            src: `/api/events/${event.id}/banner?r=${event.revision}`,
            title: `Banner de ${event.title ?? "la competencia"}`,
            context: "Información del evento",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.banner}
            src={`/api/events/${event.id}/banner?r=${event.revision}`}
            alt={`Banner de ${event.title ?? "la competencia"}`}
          />
        </PhotoInspection>
      )}
      {event.description && <p>{event.description}</p>}
      {event.location && <p>Lugar o enlace: {event.location}</p>}
      <div className={`panel ${styles.schedule}`}>
        <span className={styles.badge} data-status={event.status}>
          {statusLabels[event.status]}
        </span>
        <h2>Encuentro y cierre de convocatoria</h2>
        <p>
          <time dateTime={event.startsAt}>{formatStart(event.startsAt)}</time> ·
          Guatemala
        </p>
        {event.scheduleChanged && (
          <p className={styles.changed}>
            Fecha u hora actualizada. Consulta el horario vigente antes del
            encuentro.
          </p>
        )}
        {event.status === "closed" && (
          <p>
            El plazo de la convocatoria terminó. Este estado no indica que la
            evaluación haya finalizado.
          </p>
        )}
        {event.announcedAt && (
          <p className="muted">
            Anunciado el {formatStart(event.announcedAt)} · Guatemala
          </p>
        )}
      </div>
      <section aria-labelledby="division-themes-title">
        <h2 id="division-themes-title">Temáticas por división</h2>
        <div className={styles.divisionGrid}>
          {event.divisions.map((config) => (
            <article
              className="panel"
              key={config.division}
              aria-label={`División ${config.division}`}
            >
              <p className="eyebrow">División {config.division}</p>
              <h3>{config.theme || "Temática pendiente"}</h3>
              <p className="muted">
                {config.category
                  ? categoryLabels[config.category]
                  : "Categoría pendiente"}
              </p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
