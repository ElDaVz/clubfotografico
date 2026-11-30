import Link from "next/link";
import { requireAdmin } from "../../../modules/authentication/session";
import { listMembers } from "../../../modules/membership/service";
import { membershipSummary } from "../../../modules/membership/presentation";
import { listEvents } from "../../../modules/competitions/service";
import { upcomingEvent } from "../../../modules/competitions/presentation";
import { formatStart, periodLabel } from "../../../modules/competitions/rules";
import { recentActivity } from "../../../shared/audit-read";
import styles from "../admin.module.css";

export const dynamic = "force-dynamic";
export default async function AdminOverview() {
  const actor = await requireAdmin();
  const [members, events, activity] = await Promise.all([
    listMembers(actor),
    listEvents(actor, true),
    recentActivity(actor),
  ]);
  const summary = membershipSummary(members);
  const upcoming = upcomingEvent(events);
  const drafts = events.filter((event) => event.status === "draft");
  return (
    <>
      <p className="eyebrow">Una vista de todo el club</p>
      <h1>Resumen general</h1>
      <p className="muted">
        Socios, calendario y acciones pendientes en un mismo lugar.
      </p>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="pending-title">
          <h2 id="pending-title">Acciones pendientes</h2>
          <p>
            <strong>{summary.pending}</strong>{" "}
            {summary.pending === 1
              ? "socio activo con cuenta sin activar."
              : "socios activos con cuenta sin activar."}
          </p>
          <Link href="/admin/socios?activation=pending&status=active#padron">
            Revisar cuentas pendientes
          </Link>
          <p style={{ marginTop: "1rem" }}>
            <strong>{drafts.length}</strong>{" "}
            {drafts.length === 1
              ? "competencia en borrador."
              : "competencias en borrador."}
          </p>
          {drafts.length ? (
            <ul>
              {drafts.slice(0, 3).map((event) => (
                <li key={event.id}>
                  <Link href={`/admin/eventos/${event.id}`}>
                    Preparar {event.title ?? "Evento sin título"} ·{" "}
                    {periodLabel(event.year, event.month)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No hay borradores pendientes.</p>
          )}
          <Link href="/admin/eventos#crear-evento">Crear competencia</Link>
        </section>
        <section className={styles.card} aria-labelledby="upcoming-title">
          <h2 id="upcoming-title">Próxima competencia</h2>
          {upcoming ? (
            <>
              <span className={styles.badge}>Anunciada</span>
              <h3>{upcoming.title ?? "Evento sin título"}</h3>
              <p>{periodLabel(upcoming.year, upcoming.month)}</p>
              <p>
                <time dateTime={upcoming.startsAt}>
                  {formatStart(upcoming.startsAt)}
                </time>{" "}
                · Guatemala
              </p>
              <Link href={`/admin/eventos/${upcoming.id}`}>
                Administrar competencia
              </Link>
            </>
          ) : (
            <>
              <p>No hay una próxima competencia anunciada.</p>
              <Link href="/admin/eventos">Revisar calendario</Link>
            </>
          )}
        </section>
      </div>
      <section
        className={styles.metrics}
        aria-label="Resumen del padrón y calendario"
      >
        {[
          ["Socios registrados", summary.total],
          ["Membresías activas", summary.active],
          ["Membresías inactivas", summary.inactive],
          ["Eventos registrados", events.length],
        ].map(([label, value]) => (
          <article className={styles.card} key={label}>
            <p className="muted">{label}</p>
            <strong className={styles.value}>{value}</strong>
          </article>
        ))}
      </section>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="activity-title">
          <h2 id="activity-title">Actividad reciente</h2>
          {activity.length ? (
            <ul className={styles.activity}>
              {activity.map((item, index) => (
                <li key={`${item.createdAt}-${index}`}>
                  <span>{item.label}</span>
                  <time dateTime={item.createdAt}>
                    {formatStart(item.createdAt)} · Guatemala
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              Todavía no hay actividad administrativa para mostrar.
            </p>
          )}
        </section>
        <section
          className={styles.card}
          aria-labelledby="upcoming-features-title"
        >
          <p className="eyebrow">Próximamente</p>
          <h2 id="upcoming-features-title">El siguiente paso del club</h2>
          <p className="muted">
            Foto del mes, los premios anuales y la publicación de ganadores se
            incorporarán en próximas etapas.
          </p>
          <p>
            Hoy puedes administrar socios y eventos, gestionar fotografías
            privadas, dirigir el juzgamiento y consultar la tabla de liga.
          </p>
        </section>
      </div>
    </>
  );
}
