import Link from "next/link";
import type { ReactNode } from "react";
import type { publicEvents } from "../modules/competitions/service";
import {
  categoryLabels,
  eventLabel,
  formatStart,
  statusLabels,
} from "../modules/competitions/rules";
import styles from "../app/(public)/agenda/agenda.module.css";
type Encounter = Awaited<ReturnType<typeof publicEvents>>[number];
export function EncounterDetail({
  event,
  backHref,
  backLabel,
  action,
  children,
}: {
  event: Omit<Encounter, "title" | "status"> & {
    title: string | null;
    status: "draft" | "announced" | "closed";
    /** Supplied only to authenticated members. */
    scheduleChanged?: boolean;
  };
  backHref: string;
  backLabel: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.detailPage}>
      <Link className={styles.backLink} href={backHref}>
        <span aria-hidden="true">←</span> {backLabel}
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
          <span className={styles.detailStatus} data-status={event.status}>
            {statusLabels[event.status]}
          </span>
          <div className={styles.detailBannerTitle}>
            <p className={styles.kindChip}>{eventLabel(event)}</p>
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

            {event.kind !== "annual" && (
              <section
                className={styles.themeSection}
                aria-labelledby="division-themes"
              >
                <p className="eyebrow">Convocatoria</p>
                <h2 id="division-themes">Temas por división</h2>
                <div className={styles.themeGrid}>
                  {event.divisions.map((division) => (
                    <article
                      className={styles.themeCard}
                      key={division.division}
                      aria-label={`División ${division.division}`}
                    >
                      <span className={styles.divisionName}>
                        División {division.division}
                      </span>
                      <h3>{division.theme || "Tema por anunciar"}</h3>
                      {division.category && (
                        <span className={styles.categoryChip}>
                          {categoryLabels[division.category]}
                        </span>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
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
                  {event.scheduleChanged && (
                    <p>
                      Fecha u hora actualizada. Consulta el horario vigente
                      antes del encuentro.
                    </p>
                  )}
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
                <dd>
                  <span
                    className={styles.statusChip}
                    data-status={event.status}
                  >
                    {statusLabels[event.status]}
                  </span>
                </dd>
              </div>
            </dl>
            {action}
            <p className={styles.timeNote}>
              Todos los horarios corresponden a Guatemala.
            </p>
          </aside>
        </div>
      </article>
      {children}
    </div>
  );
}
