import Link from "next/link";
import { notFound } from "next/navigation";
import { publicEvents } from "../../../../modules/competitions/service";
import {
  categoryLabels,
  eventLabel,
  formatStart,
  statusLabels,
} from "../../../../modules/competitions/rules";
import { AppError } from "../../../../shared/errors";
import styles from "../agenda.module.css";

export const dynamic = "force-dynamic";

export default async function PublicEvent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [event] = await publicEvents((await params).id).catch((error) => {
    if (error instanceof AppError && error.status === 400) notFound();
    throw error;
  });
  if (!event) notFound();

  return (
    <div className={styles.detailPage}>
      <Link className={styles.backLink} href="/agenda">
        <span aria-hidden="true">←</span> Volver a la agenda
      </Link>
      <article>
        <div className={styles.detailBanner}>
          {event.bannerId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/events/${event.id}/banner`}
              alt={`Banner de ${event.title}`}
            />
          ) : (
            <div className={styles.bannerFallback} aria-hidden="true" />
          )}
          <div className={styles.detailBannerShade} aria-hidden="true" />
          <span className={styles.detailStatus}>
            {statusLabels[event.status]}
          </span>
          <div className={styles.detailBannerTitle}>
            <p className={styles.eventKind}>{eventLabel(event)}</p>
            <h1>{event.title}</h1>
          </div>
        </div>

        <div className={styles.detailGrid}>
          <section className={styles.detailMain}>
            <div className={styles.detailIntro}>
              <p className="eyebrow">Información del encuentro</p>
              <h2>Nos encontramos en {event.location || "Quetzaltenango"}</h2>
              {event.description && (
                <p className={styles.detailDescription}>{event.description}</p>
              )}
            </div>

            <section
              className={styles.themeSection}
              aria-labelledby="division-themes"
            >
              <p className="eyebrow">Convocatoria</p>
              <h2 id="division-themes">Temas por división</h2>
              <div className={styles.themeGrid}>
                {event.divisions.map((division) => (
                  <article className={styles.themeCard} key={division.division}>
                    <span className={styles.divisionName}>
                      División {division.division}
                    </span>
                    <h3>{division.theme || "Tema por anunciar"}</h3>
                    {division.category && (
                      <p>{categoryLabels[division.category]}</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          </section>

          <aside
            className={styles.eventFacts}
            aria-label="Detalles del encuentro"
          >
            <p className="eyebrow">Fecha y lugar</p>
            <h2>Encuentro fotográfico</h2>
            <dl>
              <div>
                <dt>Fecha y hora</dt>
                <dd>
                  <time dateTime={event.startsAt}>
                    {formatStart(event.startsAt)}
                  </time>
                </dd>
              </div>
              {event.location && (
                <div>
                  <dt>Lugar</dt>
                  <dd>{event.location}</dd>
                </div>
              )}
              <div>
                <dt>Estado</dt>
                <dd>{statusLabels[event.status]}</dd>
              </div>
            </dl>
            {event.status === "announced" && (
              <Link
                className={styles.primaryAction}
                href={`/eventos/${event.id}`}
              >
                Participar <span aria-hidden="true">↗</span>
              </Link>
            )}
            <p className={styles.timeNote}>
              Todos los horarios corresponden a Guatemala.
            </p>
          </aside>
        </div>
      </article>
    </div>
  );
}
