import Link from "next/link";
import type { EventView } from "../modules/competitions/service";
import type { listOwnEntries } from "../modules/competitions/submissions";
import {
  categoryLabels,
  eventLabel,
  formatStart,
  statusLabels,
} from "../modules/competitions/rules";
import { ActionIcon } from "./action-icon";
import styles from "./member-event-list.module.css";

type OwnEntry = Awaited<ReturnType<typeof listOwnEntries>>[number];

export function MemberEventList({
  events,
  entries,
  memberId,
  division,
}: {
  events: EventView[];
  entries: OwnEntry[];
  memberId: string | null;
  division: string | null;
}) {
  const entriesByEvent = new Map<string, Map<number, OwnEntry>>();
  for (const entry of entries) {
    const eventEntries = entriesByEvent.get(entry.eventId) ?? new Map();
    eventEntries.set(entry.slot, entry);
    entriesByEvent.set(entry.eventId, eventEntries);
  }

  return (
    <section className={styles.workspace}>
      <header className={styles.heading}>
        <p className="eyebrow">Calendario privado del club</p>
        <h1>Competencias anunciadas</h1>
        <p className="muted">
          Consulta fechas, temáticas y tus fotografías. Horarios de Guatemala.
        </p>
      </header>
      {events.length ? (
        <div className={styles.list}>
          {events.map((event) => {
            const slots = entriesByEvent.get(event.id) ?? new Map();
            const submitted = [...slots.values()].filter(
              (entry) => entry.mediaId || entry.pendingId,
            ).length;
            const processing = [...slots.values()].filter(
              (entry) => entry.pendingId,
            ).length;
            const divisionConfig = event.divisions.find(
              (item) => item.division === division,
            );
            const detailsHref = `/eventos/${event.id}`;
            const photoHref = memberId
              ? `${detailsHref}#fotografias-${memberId}`
              : detailsHref;
            const month = new Intl.DateTimeFormat("es-GT", {
              timeZone: "America/Guatemala",
              month: "short",
            })
              .format(new Date(event.startsAt))
              .replace(".", "")
              .toLocaleUpperCase("es-GT");
            const day = new Intl.DateTimeFormat("es-GT", {
              timeZone: "America/Guatemala",
              day: "2-digit",
            }).format(new Date(event.startsAt));

            return (
              <article className={styles.card} key={event.id}>
                <Link
                  className={styles.dateBlock}
                  href={detailsHref}
                  aria-label={`Ver ${event.title ?? "evento"}, ${formatStart(event.startsAt)}`}
                >
                  {event.bannerId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className={styles.banner}
                      src={`/api/events/${event.id}/banner?r=${event.revision}`}
                      alt=""
                    />
                  )}
                  <span className={styles.dateMonth}>{month}</span>
                  <span className={styles.dateDay}>{day}</span>
                </Link>
                <div className={styles.content}>
                  <div className={styles.eventMeta}>
                    <p className="eyebrow">{eventLabel(event)}</p>
                    <span className={styles.badge} data-status={event.status}>
                      {statusLabels[event.status]}
                    </span>
                  </div>
                  <h2>
                    <Link href={detailsHref}>
                      {event.title ?? "Evento sin título"}
                    </Link>
                  </h2>
                  <p className={styles.when}>
                    <ActionIcon name="calendar" />
                    {formatStart(event.startsAt)} · Guatemala
                  </p>
                  {event.scheduleChanged && (
                    <p className={styles.notice}>
                      Fecha u hora actualizada. Revisa el horario vigente.
                    </p>
                  )}
                  {divisionConfig && (
                    <p className={styles.theme}>
                      <strong>División {division}</strong>
                      <span>{divisionConfig.theme}</span>
                      <span>
                        {divisionConfig.category
                          ? categoryLabels[divisionConfig.category]
                          : "Categoría pendiente"}
                      </span>
                    </p>
                  )}
                  {event.kind === "annual" ? (
                    <p className="muted">
                      Las fotografías clasificadas provienen de los resultados
                      finalizados de la temporada. No se admiten cargas
                      manuales.
                    </p>
                  ) : (
                    memberId && (
                      <div
                        className={styles.slots}
                        role="group"
                        aria-label={`${submitted} de 4 fotografías inscritas${processing ? `, ${processing} en validación` : ""}`}
                      >
                        <div className={styles.slotGrid}>
                          {[1, 2, 3, 4].map((slot) => {
                            const entry = slots.get(slot);
                            return (
                              <div
                                className={styles.slot}
                                data-filled={Boolean(entry?.mediaId)}
                                data-processing={Boolean(entry?.pendingId)}
                                data-error={entry?.status === "error"}
                                key={slot}
                                aria-label={`Fotografía ${slot}: ${entry?.status ?? "vacío"}`}
                              >
                                {entry?.mediaId ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={`/api/submissions/${entry.mediaId}/file`}
                                    alt=""
                                    loading="lazy"
                                  />
                                ) : (
                                  <span aria-hidden="true">{slot}</span>
                                )}
                                {entry?.pendingId && (
                                  <span className={styles.processing}>
                                    Validando
                                  </span>
                                )}
                                {entry?.status === "error" && (
                                  <span className={styles.error}>Revisar</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <span className={styles.slotCount}>
                          {submitted}/4 fotografías
                          {processing > 0 && ` · ${processing} en validación`}
                        </span>
                      </div>
                    )
                  )}
                  <div className={styles.actions}>
                    {memberId && event.kind !== "annual" && (
                      // Native fragment anchor: Next's router writes hash URLs
                      // without emitting the hashchange the photo dialog listens for.
                      <a className={styles.action} href={photoHref}>
                        <ActionIcon
                          name={
                            event.status === "closed" ? "inspect" : "upload"
                          }
                        />
                        {event.status === "closed"
                          ? "Ver mis fotos"
                          : "Subir fotografías"}
                      </a>
                    )}
                    <Link className={styles.details} href={detailsHref}>
                      Ver encuentro <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className={styles.empty}>Todavía no hay competencias anunciadas.</p>
      )}
    </section>
  );
}
