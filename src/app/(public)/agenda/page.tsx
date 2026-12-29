import Link from "next/link";
import { publicEvents } from "../../../modules/competitions/service";
import {
  categoryLabels,
  eventLabel,
  formatStart,
  statusLabels,
} from "../../../modules/competitions/rules";
import styles from "./agenda.module.css";

export const dynamic = "force-dynamic";

type PublicEvent = Awaited<ReturnType<typeof publicEvents>>[number];

function eventTime(event: PublicEvent) {
  return new Date(event.startsAt).getTime();
}

function EventBanner({ event }: { event: PublicEvent }) {
  if (!event.bannerId)
    return <div className={styles.bannerFallback} aria-hidden="true" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.banner}
      src={`/api/events/${event.id}/banner`}
      alt={`Banner de ${event.title}`}
    />
  );
}

function DivisionTags({ event }: { event: PublicEvent }) {
  return (
    <ul className={styles.divisionTags} aria-label="Temas por división">
      {event.divisions.map((division) => (
        <li key={division.division}>
          <span>{division.division}</span>
          {division.category && (
            <span>{categoryLabels[division.category]}</span>
          )}
          {division.theme && <span>{division.theme}</span>}
        </li>
      ))}
    </ul>
  );
}

function EventRow({ event }: { event: PublicEvent }) {
  return (
    <article className={styles.eventRow}>
      <div className={styles.rowDate}>
        <time dateTime={event.startsAt}>{formatStart(event.startsAt)}</time>
        <span>{eventLabel(event)}</span>
      </div>
      <div className={styles.rowContent}>
        <span className={styles.status}>{statusLabels[event.status]}</span>
        <h3>
          <Link href={`/agenda/${event.id}`}>{event.title}</Link>
        </h3>
        {event.location && <p>{event.location}</p>}
      </div>
      <Link
        className={styles.rowLink}
        href={`/agenda/${event.id}`}
        aria-label={`Ver ${event.title}`}
      >
        <span aria-hidden="true">↗</span>
      </Link>
    </article>
  );
}

export default async function Agenda() {
  const events = await publicEvents();
  const chronological = [...events].sort(
    (first, second) =>
      eventTime(first) - eventTime(second) || first.id.localeCompare(second.id),
  );
  const featured = chronological.find((event) => event.status === "announced");
  const remaining = chronological.filter((event) => event.id !== featured?.id);

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className="eyebrow">Club Fotográfico Quetzaltenango</p>
        <h1>Agenda del club</h1>
        <p>
          Salones, convocatorias y encuentros. Todos los horarios están en hora
          de Guatemala.
        </p>
      </header>

      {featured && (
        <section
          className={styles.featuredSection}
          aria-labelledby="next-event"
        >
          <article className={styles.featured}>
            <EventBanner event={featured} />
            <div className={styles.featuredShade} aria-hidden="true" />
            <div className={styles.featuredContent}>
              <div className={styles.dateBadge}>
                <span>Próxima convocatoria</span>
                <time dateTime={featured.startsAt}>
                  {formatStart(featured.startsAt)}
                </time>
              </div>
              <p className={styles.eventKind}>{eventLabel(featured)}</p>
              <h2 id="next-event">{featured.title}</h2>
              {featured.location && (
                <p className={styles.location}>{featured.location}</p>
              )}
              {featured.description && (
                <p className={styles.description}>{featured.description}</p>
              )}
              {featured.kind !== "annual" && <DivisionTags event={featured} />}
              <div className={styles.featuredActions}>
                <Link
                  className={styles.primaryAction}
                  href={`/eventos/${featured.id}`}
                >
                  Participar <span aria-hidden="true">↗</span>
                </Link>
                <Link
                  className={styles.secondaryAction}
                  href={`/agenda/${featured.id}`}
                >
                  Ver encuentro
                </Link>
              </div>
            </div>
          </article>
        </section>
      )}

      {remaining.length > 0 ? (
        <section className={styles.listSection} aria-labelledby="other-events">
          <div className={styles.sectionHeading}>
            <div>
              <p className="eyebrow">Calendario del club</p>
              <h2 id="other-events">
                {featured ? "Otros encuentros" : "Encuentros anunciados"}
              </h2>
            </div>
            <span>
              {remaining.length}{" "}
              {remaining.length === 1 ? "encuentro" : "encuentros"}
            </span>
          </div>
          <div className={styles.eventList}>
            {remaining.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </div>
        </section>
      ) : !featured ? (
        <section className={styles.emptyState}>
          <p className="eyebrow">Calendario del club</p>
          <h2>Aún no hay encuentros anunciados</h2>
          <p>Cuando el club publique una convocatoria, aparecerá aquí.</p>
        </section>
      ) : null}
    </div>
  );
}
