import Link from "next/link";
import { requireAdmin } from "../../../modules/authentication/session";
import { listMembers } from "../../../modules/membership/service";
import { membershipSummary } from "../../../modules/membership/presentation";
import { listEvents } from "../../../modules/competitions/service";
import {
  dashboardEvent,
  dashboardStage,
  dashboardStages,
} from "../../../modules/competitions/presentation";
import { eventPublicationStatus } from "../../../modules/publishing/service";
import { formatStart, eventLabel } from "../../../modules/competitions/rules";
import { recentActivity } from "../../../shared/audit-read";
import {
  activityCategories,
  activityCategory,
} from "../../../shared/activity-presentation";
import { overviewMetrics } from "../../../shared/overview-metrics";
import styles from "./overview.module.css";
import { ActionIcon } from "../../../components/action-icon";

export const dynamic = "force-dynamic";
export default async function AdminOverview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireAdmin();
  const params = await searchParams;
  const category = activityCategory(params.actividad);
  const [members, events, activity] = await Promise.all([
    listMembers(actor),
    listEvents(actor, true),
    recentActivity(actor, category),
  ]);
  const summary = membershipSummary(members);
  const metrics = overviewMetrics(members, events);
  const highlight = dashboardEvent(events);
  const publication = highlight
    ? await eventPublicationStatus(actor, highlight.event.id)
    : { published: false, current: false };
  const stage = highlight
    ? dashboardStage(highlight.event, publication.published)
    : 0;
  const drafts = events.filter((event) => event.status === "draft");
  const event = highlight?.event;
  const status =
    stage === 5
      ? publication.current
        ? "Publicada"
        : "Publicada anteriormente"
      : event?.judgingState === "preparing"
        ? "Panel en preparación"
        : dashboardStages[stage];
  return (
    <div className={styles.overview}>
      <header className={styles.heading}>
        <div>
          <p className="eyebrow">Una vista de todo el club</p>
          <h1>Resumen general</h1>
        </div>
        <Link className={styles.button} href="/admin/eventos#crear-evento">
          <ActionIcon name="plus" />
          Crear competencia
        </Link>
      </header>
      <section
        className={styles.metrics}
        aria-label="Resumen del padrón y calendario"
      >
        {metrics.map((metric) => (
          <article className={styles.card} key={metric.label}>
            <div className={styles.kpi}>
              <span className={styles.tile}>
                <ActionIcon name={metric.icon} />
              </span>
              <div>
                <strong>{metric.value}</strong>
                <p>{metric.label}</p>
              </div>
            </div>
            <div
              className={styles.bar}
              role="progressbar"
              aria-label={metric.measure}
              aria-valuemin={0}
              aria-valuemax={metric.total || 1}
              aria-valuenow={metric.count}
              aria-valuetext={`${metric.count} de ${metric.total}`}
            >
              <span style={{ width: `${metric.percent}%` }} />
            </div>
            <p className={styles.measure}>
              {metric.measure}
              <span>
                {metric.count}/{metric.total}
              </span>
            </p>
          </article>
        ))}
      </section>
      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="pending-title">
          <h2 id="pending-title">Acciones pendientes</h2>
          <div className={styles.pending}>
            <span
              className={styles.tile}
              data-tone={summary.pending ? "warning" : "success"}
            >
              <ActionIcon name={summary.pending ? "alert" : "check"} />
            </span>
            <p>
              <b>{summary.pending}</b>{" "}
              {summary.pending === 1
                ? "socio activo con cuenta sin activar."
                : "socios activos con cuenta sin activar."}
            </p>
            {summary.pending > 0 && (
              <Link
                className={styles.smallButton}
                href="/admin/socios?activation=pending&status=active#padron"
                aria-label="Revisar cuentas pendientes"
              >
                Revisar
              </Link>
            )}
          </div>
          <div className={styles.pending}>
            <span
              className={styles.tile}
              data-tone={drafts.length ? "warning" : "success"}
            >
              <ActionIcon name={drafts.length ? "calendar" : "check"} />
            </span>
            <p>
              <b>{drafts.length}</b>{" "}
              {drafts.length === 1
                ? "competencia en borrador."
                : "competencias en borrador."}
            </p>
            <Link
              className={styles.smallButton}
              href={
                drafts.length
                  ? "/admin/eventos?status=draft"
                  : "/admin/eventos#crear-evento"
              }
            >
              {drafts.length ? (
                "Revisar"
              ) : (
                <>
                  <ActionIcon name="plus" />
                  Crear
                </>
              )}
            </Link>
          </div>
          {!drafts.length && (
            <p className={styles.hint}>No hay borradores pendientes.</p>
          )}
        </section>
        <section className={styles.card} aria-labelledby="event-title">
          <div className={styles.cardHeading}>
            <h2 id="event-title">{highlight?.heading ?? "Competencias"}</h2>
            {event && (
              <span className={styles.badge} data-stage={stage}>
                <ActionIcon name="calendar" />
                {status}
              </span>
            )}
          </div>
          {event ? (
            <>
              <h3 className={styles.eventName}>
                {event.title ?? "Evento sin título"}
              </h3>
              <p className={styles.eventPeriod}>{eventLabel(event)}</p>
              <p className={styles.date}>
                <ActionIcon name="clock" />
                <time dateTime={event.startsAt}>
                  {formatStart(event.startsAt)}
                </time>{" "}
                · Guatemala
              </p>
              <div className={styles.stageScroll}>
                <ol
                  className={styles.stages}
                  aria-label="Etapas de la competencia"
                >
                  {dashboardStages.map((label, index) => (
                    <li
                      key={label}
                      aria-current={index === stage ? "step" : undefined}
                      data-complete={index < stage}
                    >
                      <span aria-hidden="true">
                        {index < stage ? (
                          <ActionIcon name="check" />
                        ) : (
                          index + 1
                        )}
                      </span>
                      {label}
                    </li>
                  ))}
                </ol>
              </div>
              <div className={styles.actions}>
                <Link
                  className={styles.primary}
                  href={`/admin/eventos/${event.id}`}
                >
                  <ActionIcon name="sliders" />
                  Administrar competencia
                </Link>
                {stage >= 4 ? (
                  <Link
                    className={styles.button}
                    href={`/admin/eventos/${event.id}/publicacion`}
                  >
                    <ActionIcon name="globe" />
                    Revisar publicación
                  </Link>
                ) : (
                  (stage >= 2 || event.judgingState === "preparing") && (
                    <Link
                      className={styles.button}
                      href={`/admin/eventos/${event.id}/juzgamiento`}
                    >
                      <ActionIcon name="trophy" />
                      Abrir modo evento
                    </Link>
                  )
                )}
              </div>
            </>
          ) : (
            <p className={styles.hint}>No hay competencias para mostrar.</p>
          )}
        </section>
      </div>
      <section className={styles.card} aria-labelledby="activity-title">
        <div className={styles.cardHeading}>
          <h2 id="activity-title">Actividad reciente</h2>
          <nav className={styles.chips} aria-label="Filtrar actividad">
            {activityCategories.map((filter) => (
              <Link
                key={filter.value}
                href={
                  filter.value === "todo"
                    ? "/admin"
                    : `/admin?actividad=${filter.value}`
                }
                scroll={false}
                prefetch={false}
                aria-current={category === filter.value ? "true" : undefined}
              >
                <ActionIcon name={filter.icon} />
                {filter.label}
              </Link>
            ))}
          </nav>
        </div>
        {activity.length ? (
          <ul className={styles.activity}>
            {activity.map((item) => {
              const group = activityCategories.find(
                (filter) => filter.value === item.category,
              )!;
              return (
                <li key={item.id}>
                  <span className={styles.tile} data-kind={item.category}>
                    <ActionIcon name={group.icon} />
                  </span>
                  <div>
                    <b>{item.label}</b>
                    <small>{group.label}</small>
                  </div>
                  <time
                    dateTime={item.createdAt}
                    title={`${formatStart(item.createdAt)} · Guatemala`}
                  >
                    {item.relativeTime}
                  </time>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.hint}>
            No hay actividad{" "}
            {category === "todo"
              ? "administrativa"
              : `de ${activityCategories.find((filter) => filter.value === category)!.label.toLocaleLowerCase("es")}`}{" "}
            para mostrar.
          </p>
        )}
      </section>
    </div>
  );
}
