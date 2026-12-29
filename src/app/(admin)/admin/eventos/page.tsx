import Link from "next/link";
import { requireAdmin } from "../../../../modules/authentication/session";
import { listEvents } from "../../../../modules/competitions/service";
import { annualReadiness } from "../../../../modules/awards/annual";
import { database } from "../../../../shared/db";
import {
  localStart,
  statusLabels,
} from "../../../../modules/competitions/rules";
import { AdminEventList } from "../../../../components/admin-event-list";
import { CreateEventDialog } from "../../../../components/create-event-dialog";
import { ActionIcon } from "../../../../components/action-icon";
import styles from "../../../../components/admin-events.module.css";

export const dynamic = "force-dynamic";
export default async function AdminEvents({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const actor = await requireAdmin();
  const now = new Date();
  const today = localStart(now);
  const requested = Number(query.seasonYear ?? query.year ?? today.slice(0, 4));
  const seasonYear =
    Number.isInteger(requested) && requested >= 2000 && requested <= 9999
      ? requested
      : Number(today.slice(0, 4));
  const defaultDate = localStart(new Date(now.getTime() + 86400000)).slice(
    0,
    10,
  );
  const [events, annualInfo] = await Promise.all([
    listEvents(actor, true),
    annualReadiness(database(), seasonYear),
  ]);
  const league = events.filter(
    (event) => event.kind === "league" && event.seasonYear === seasonYear,
  );
  const annualEvent = events.find(
    (event) => event.kind === "annual" && event.seasonYear === seasonYear,
  );
  const next = Array.from({ length: 11 }, (_, i) => i + 1).find(
    (jornada) => !league.some((event) => event.jornada === jornada),
  );
  return (
    <div className={styles.shell}>
      <header className={styles.heading}>
        <div>
          <p className="eyebrow">Administración · Temporadas y encuentros</p>
          <h1>Competencias del club</h1>
        </div>
        <div className={styles.actions}>
          <nav className={styles.year} aria-label="Seleccionar temporada">
            {seasonYear > 2000 && (
              <Link
                href={`?seasonYear=${seasonYear - 1}`}
                aria-label="Temporada anterior"
                scroll={false}
              >
                <ActionIcon name="previous" />
              </Link>
            )}
            <strong aria-live="polite">{seasonYear}</strong>
            {seasonYear < 9999 && (
              <Link
                href={`?seasonYear=${seasonYear + 1}`}
                aria-label="Temporada siguiente"
                scroll={false}
              >
                <ActionIcon name="next" />
              </Link>
            )}
          </nav>
          {next && (
            <CreateEventDialog
              id="crear-evento"
              seasonYear={seasonYear}
              jornada={next}
              defaultDate={defaultDate}
              label="Preparar siguiente jornada"
              triggerClassName={styles.primary}
            />
          )}
        </div>
      </header>
      {query.eliminado === "1" && <p role="status">Borrador eliminado.</p>}
      <section aria-labelledby="league-title">
        <h2 id="league-title">Liga {seasonYear}</h2>
        <div className={styles.jornadas}>
          {Array.from({ length: 11 }, (_, i) => i + 1).map((jornada) => {
            const event = league.find((item) => item.jornada === jornada);
            const status =
              event?.judgingState === "finished"
                ? "Finalizada"
                : event?.judgingState === "active"
                  ? "En juzgamiento"
                  : event
                    ? statusLabels[event.status]
                    : "Sin preparar";
            return (
              <article
                className={`${styles.card} ${styles.jornada}`}
                key={jornada}
                aria-label={`Jornada ${jornada}`}
              >
                <div className={styles.toolbar}>
                  <h3>Jornada {jornada}</h3>
                  <span className={styles.tile}>
                    <ActionIcon name="camera" />
                  </span>
                </div>
                <span className={styles.badge} data-state={status}>
                  <ActionIcon
                    name={
                      event?.judgingState === "finished"
                        ? "check"
                        : event?.judgingState === "active"
                          ? "play"
                          : "calendar"
                    }
                  />
                  {status}
                </span>
                {event ? (
                  <>
                    <Link href={`/admin/eventos/${event.id}`}>
                      {event.title ?? "Evento sin título"}
                    </Link>
                    <div className={styles.actions}>
                      <Link
                        className={styles.button}
                        href={`/admin/eventos/${event.id}`}
                      >
                        <ActionIcon name="sliders" />
                        Gestionar
                      </Link>
                      {event.judgingState && event.announcedAt && (
                        <Link
                          className={styles.button}
                          href={`/admin/eventos/${event.id}/${event.judgingState === "finished" ? "publicacion" : "juzgamiento"}`}
                        >
                          <ActionIcon
                            name={
                              event.judgingState === "finished"
                                ? "trophy"
                                : "play"
                            }
                          />
                          {event.judgingState === "finished"
                            ? "Resultados"
                            : "Juzgar"}
                        </Link>
                      )}
                    </div>
                  </>
                ) : jornada === next ? (
                  <CreateEventDialog
                    id={`preparar-${seasonYear}-${jornada}`}
                    seasonYear={seasonYear}
                    jornada={jornada}
                    defaultDate={defaultDate}
                    label={`Preparar jornada ${jornada}`}
                    triggerClassName={styles.secondary}
                  />
                ) : (
                  <p className="muted">Pendiente</p>
                )}
              </article>
            );
          })}
          <article
            className={`${styles.card} ${styles.jornada}`}
            aria-label={`Jornada anual ${seasonYear}`}
          >
            <div className={styles.toolbar}>
              <h3>Jornada anual</h3>
              <span className={styles.tile}>
                <ActionIcon name="trophy" />
              </span>
            </div>
            <span
              className={styles.badge}
              data-state={
                annualEvent?.judgingState === "finished"
                  ? "Finalizada"
                  : annualEvent?.judgingState === "active"
                    ? "En juzgamiento"
                    : annualEvent
                      ? statusLabels[annualEvent.status]
                      : annualInfo.ready
                        ? "Lista"
                        : "Bloqueada"
              }
            >
              <ActionIcon
                name={
                  annualEvent?.judgingState === "finished"
                    ? "check"
                    : annualEvent?.judgingState === "active"
                      ? "play"
                      : annualInfo.ready
                        ? "trophy"
                        : "lock"
                }
              />
              {annualEvent?.judgingState === "finished"
                ? "Finalizada"
                : annualEvent?.judgingState === "active"
                  ? "En juzgamiento"
                  : annualEvent
                    ? statusLabels[annualEvent.status]
                    : `${annualInfo.completedCount}/11 finalizadas`}
            </span>
            {annualEvent ? (
              <>
                <Link href={`/admin/eventos/${annualEvent.id}`}>
                  {annualEvent.title ?? "Jornada anual"}
                </Link>
                <div className={styles.actions}>
                  <Link
                    className={styles.button}
                    href={`/admin/eventos/${annualEvent.id}`}
                  >
                    <ActionIcon name="sliders" />
                    Gestionar
                  </Link>
                  {annualEvent.announcedAt && (
                    <Link
                      className={styles.button}
                      href={`/admin/eventos/${annualEvent.id}/juzgamiento`}
                    >
                      <ActionIcon name="play" />
                      {annualEvent.judgingState === "finished"
                        ? "Resultados"
                        : "Juzgar"}
                    </Link>
                  )}
                </div>
              </>
            ) : annualInfo.ready ? (
              <CreateEventDialog
                id={`preparar-anual-${seasonYear}`}
                kind="annual"
                seasonYear={seasonYear}
                defaultDate={defaultDate}
                label="Preparar jornada anual"
                triggerClassName={styles.primary}
              />
            ) : (
              <p className="muted">
                Requiere las 11 jornadas finalizadas (
                {annualInfo.completedCount}/11).
              </p>
            )}
          </article>
        </div>
        {annualEvent?.judgingState === "finished" && (
          <Link
            className={styles.button}
            style={{ justifySelf: "start" }}
            href={`/admin/temporadas/${seasonYear}/cierre`}
          >
            <ActionIcon name="lock" />
            Cierre de temporada
          </Link>
        )}
      </section>
      <section className="stack" aria-labelledby="independent-title">
        <div className={styles.toolbar}>
          <h2 id="independent-title">Encuentros independientes</h2>
          <CreateEventDialog
            id="crear-independiente"
            kind="independent"
            defaultDate={defaultDate}
            label="Crear encuentro independiente"
            triggerClassName={styles.button}
          />
        </div>
        <p className="muted">
          No suman puntos de liga ni clasifican a premios anuales.
        </p>
        <AdminEventList
          events={events.filter((event) => event.kind === "independent")}
        />
      </section>
    </div>
  );
}
