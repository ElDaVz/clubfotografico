import Link from "next/link";
import { requireAdmin } from "../../../../modules/authentication/session";
import { listEvents } from "../../../../modules/competitions/service";
import {
  localStart,
  statusLabels,
} from "../../../../modules/competitions/rules";
import { AdminEventList } from "../../../../components/admin-event-list";
import { CreateEventDialog } from "../../../../components/create-event-dialog";
import styles from "../../../../components/events.module.css";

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
  const events = await listEvents(actor, true);
  const league = events.filter(
    (event) => event.kind === "league" && event.seasonYear === seasonYear,
  );
  const next = Array.from({ length: 11 }, (_, i) => i + 1).find(
    (jornada) => !league.some((event) => event.jornada === jornada),
  );
  return (
    <>
      <p className="eyebrow">Administración · Temporadas y encuentros</p>
      <h1>Competencias del club</h1>
      {query.eliminado === "1" && <p role="status">Borrador eliminado.</p>}
      <form method="get" className="toolbar" aria-label="Seleccionar temporada">
        <label>
          Temporada{" "}
          <input
            name="seasonYear"
            type="number"
            min={2000}
            max={9999}
            required
            defaultValue={seasonYear}
          />
        </label>
        <button>Ver temporada</button>
      </form>
      <section aria-labelledby="league-title">
        <div className="toolbar">
          <h2 id="league-title">Liga {seasonYear}</h2>
          {next && (
            <CreateEventDialog
              id="crear-evento"
              seasonYear={seasonYear}
              jornada={next}
              defaultDate={defaultDate}
              label="Preparar siguiente jornada"
            />
          )}
        </div>
        <div className={styles.jornadas}>
          {Array.from({ length: 11 }, (_, i) => i + 1).map((jornada) => {
            const event = league.find((item) => item.jornada === jornada);
            return (
              <article
                className="panel stack"
                key={jornada}
                aria-label={`Jornada ${jornada}`}
              >
                <h3>Jornada {jornada}</h3>
                {event ? (
                  <>
                    <p>
                      <Link href={`/admin/eventos/${event.id}`}>
                        {event.title ?? "Evento sin título"}
                      </Link>
                    </p>
                    <p>
                      {event.judgingState === "finished"
                        ? "Finalizada"
                        : event.judgingState === "active"
                          ? "En juzgamiento"
                          : statusLabels[event.status]}
                    </p>
                    <Link href={`/admin/eventos/${event.id}`}>
                      {event.status === "draft"
                        ? "Continuar borrador"
                        : "Administrar jornada"}
                    </Link>
                    {event.judgingState && event.announcedAt && (
                      <Link href={`/admin/eventos/${event.id}/juzgamiento`}>
                        {event.judgingState === "finished"
                          ? "Ver resultados"
                          : "Abrir juzgamiento"}
                      </Link>
                    )}
                  </>
                ) : (
                  <>
                    <p>Sin preparar</p>
                    <CreateEventDialog
                      id={`preparar-${seasonYear}-${jornada}`}
                      seasonYear={seasonYear}
                      jornada={jornada}
                      defaultDate={defaultDate}
                      label={`Preparar jornada ${jornada}`}
                    />
                  </>
                )}
              </article>
            );
          })}
        </div>
      </section>
      <section className="stack" aria-labelledby="independent-title">
        <div className="toolbar">
          <h2 id="independent-title">Encuentros independientes</h2>
          <CreateEventDialog
            id="crear-independiente"
            kind="independent"
            defaultDate={defaultDate}
            label="Crear encuentro independiente"
          />
        </div>
        <p>No suman puntos de liga ni clasifican a premios anuales.</p>
        <AdminEventList
          events={events.filter((event) => event.kind === "independent")}
        />
      </section>
    </>
  );
}
