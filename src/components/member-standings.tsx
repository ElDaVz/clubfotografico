"use client";
import { PhotoInspection } from "./photo-inspection";
import { useEffect, useState } from "react";
import type {
  MemberTableView,
  MemberCommentsView,
} from "../modules/standings/service";
import { StandingsFilters, standingsParameters } from "./standings-filters";
import { PhotoPreview, PointComposition } from "./league-presentation";
import { EventDialog } from "./event-dialog";
import base from "./standings.module.css";
import styles from "./member-standings.module.css";

export function MemberStandings({ view }: { view: MemberTableView }) {
  return (
    <div className={styles.workspace}>
      <header>
        <p className="eyebrow">Liga {view.filters.year}</p>
        <h1>¿Cómo voy?</h1>
      </header>
      <StandingsFilters filters={view.filters} basePath="/tablas">
        <MemberResults
          key={standingsParameters(view.filters).toString()}
          view={view}
        />
      </StandingsFilters>
    </div>
  );
}
function MemberResults({ view }: { view: MemberTableView }) {
  const [showTiebreak, setShowTiebreak] = useState(false);
  const [page, setPage] = useState(0);
  const personal = view.personal;
  const hasAdjustments = view.rankings.some((row) => row.adjustments !== 0);
  const pages = Math.max(1, Math.ceil(view.rankings.length / 25));
  const basePoints = personal
    ? personal.participation + personal.placement + personal.monthlyBonus
    : 0;
  const segments = personal
    ? [
        {
          name: "Participación",
          points: personal.participation,
          color: "var(--gray)",
        },
        { name: "Premios", points: personal.placement, color: "var(--accent)" },
        {
          name: "Foto del mes",
          points: personal.monthlyBonus,
          color: "#d3aa30",
        },
      ]
    : [];
  const groups = new Map<number, MemberTableView["photos"]>();
  for (const photo of view.photos)
    groups.set(photo.month, [...(groups.get(photo.month) ?? []), photo]);
  const hasLowerPlaces = view.rankings.some(
    (row) => row.places[3] > 0 || row.places[4] > 0,
  );
  const placeColumns =
    view.filters.division === "Master" && !hasLowerPlaces ? 3 : 5;
  return (
    <div className={styles.sections}>
      <section className={styles.hero} aria-label="Mi posición">
        {personal ? (
          <>
            <div className={styles.rank}>
              <strong>{personal.rank}.º</strong>
              <span>puesto</span>
            </div>
            <div className={styles.summary}>
              <p className="eyebrow">
                {view.member.name} ·{" "}
                {view.filters.division
                  ? `División ${view.filters.division}`
                  : "General"}
              </p>
              <h2>
                {personal.rank === 1
                  ? "Vas en primer lugar"
                  : view.distanceToFirst === 0
                    ? "Tienes los mismos puntos que el primer lugar"
                    : `Estás a ${view.distanceToFirst} ${view.distanceToFirst === 1 ? "punto" : "puntos"} del primer lugar`}
              </h2>
              <p className={styles.myTotal}>
                <strong>{personal.total}</strong> puntos de liga
              </p>
              <div
                className={styles.bar}
                role="img"
                aria-label={`Puntos obtenidos: ${personal.participation} de participación, ${personal.placement} por premios y ${personal.monthlyBonus} por Foto del mes. Ajustes: ${personal.adjustments}. Total: ${personal.total}.`}
              >
                {segments.map((segment) => (
                  <span
                    key={segment.name}
                    style={{
                      background: segment.color,
                      width: `${basePoints ? (segment.points / basePoints) * 100 : 0}%`,
                    }}
                  />
                ))}
              </div>
              <div className={styles.legend}>
                {segments.map((segment) => (
                  <span key={segment.name}>
                    <i
                      aria-hidden="true"
                      style={{ background: segment.color }}
                    />
                    {segment.name} <strong>{segment.points}</strong>
                  </span>
                ))}
              </div>
              {personal.adjustments !== 0 && (
                <p className={styles.adjustment}>
                  Ajustes del club:{" "}
                  <strong>
                    {personal.adjustments > 0 ? "+" : ""}
                    {personal.adjustments}
                  </strong>{" "}
                  puntos
                </p>
              )}
            </div>
          </>
        ) : (
          <div>
            <h2>Sin participación registrada</h2>
            <p className="muted">
              No tienes fotografías con puntos registrados para estos filtros.
            </p>
          </div>
        )}
      </section>
      <section aria-labelledby="my-photos-title">
        <h2 id="my-photos-title">Mis fotos</h2>
        {view.photos.length ? (
          [...groups]
            .sort(([a], [b]) => b - a)
            .map(([jornada, photos]) => (
              <section className={styles.jornada} key={jornada}>
                <h3>
                  Jornada {jornada} · {photos[0].eventTitle}
                </h3>
                <div className={styles.photos}>
                  {[...photos]
                    .sort(
                      (a, b) =>
                        (a.place ?? 6) - (b.place ?? 6) ||
                        a.title.localeCompare(b.title, "es"),
                    )
                    .map((photo) => (
                      <MemberPhoto key={photo.id} photo={photo} />
                    ))}
                </div>
              </section>
            ))
        ) : (
          <p className="muted">
            Sin fotos con puntos registrados para estos filtros.
          </p>
        )}
      </section>
      <section aria-labelledby="league-ranking-title">
        <header className={styles.tableHeading}>
          <div>
            <h2 id="league-ranking-title">
              {view.filters.division
                ? `División ${view.filters.division}`
                : "Clasificación general"}
            </h2>
            <p className="muted">
              {view.rankings.length} participantes ·{" "}
              {view.filters.month
                ? `Jornada ${view.filters.month}`
                : "Acumulado de temporada"}
            </p>
          </div>
          <button
            className="secondary"
            aria-pressed={showTiebreak}
            onClick={() => setShowTiebreak(!showTiebreak)}
          >
            {showTiebreak ? "Ocultar desempate" : "Ver desempate"}
          </button>
        </header>
        {view.rankings.length ? (
          <>
            <div
              className={base.scroll}
              role="region"
              aria-label="Clasificación completa, desplazamiento horizontal"
              tabIndex={0}
            >
              <table
                className={`${base.table} ${showTiebreak ? "" : styles.compactTable}`}
                aria-label="Clasificación de liga"
              >
                <thead>
                  <tr>
                    <th className={base.position} scope="col">
                      Puesto
                    </th>
                    <th className={base.member} scope="col">
                      Socio
                    </th>
                    {!view.filters.division && <th scope="col">División</th>}
                    <th scope="col">Participación</th>
                    <th scope="col">Premios</th>
                    <th scope="col">Foto del mes</th>
                    {hasAdjustments && <th scope="col">Ajustes</th>}
                    <th className={base.total} scope="col">
                      Total
                    </th>
                    {showTiebreak && (
                      <>
                        <th scope="col">Victorias del mes</th>
                        {Array.from(
                          { length: placeColumns },
                          (_, i) => i + 1,
                        ).map((place) => (
                          <th scope="col" key={place}>
                            {place}.º
                          </th>
                        ))}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {view.rankings
                    .slice(page * 25, (page + 1) * 25)
                    .map((row, index) => (
                      <tr
                        key={page * 25 + index}
                        className={row.isMe ? styles.mine : undefined}
                      >
                        <td className={base.position}>
                          <span
                            className={base.rank}
                            data-podium={row.rank <= 3 ? row.rank : undefined}
                          >
                            {row.rank}
                          </span>
                        </td>
                        <th className={base.member} scope="row">
                          {row.name}
                          {row.isMe && <span className={styles.you}>Tú</span>}
                        </th>
                        {!view.filters.division && (
                          <td>{row.divisions.join(" · ")}</td>
                        )}
                        <td>{row.participation}</td>
                        <td>{row.placement}</td>
                        <td>{row.monthlyBonus}</td>
                        {hasAdjustments && (
                          <td>
                            {row.adjustments > 0 ? "+" : ""}
                            {row.adjustments}
                          </td>
                        )}
                        <td className={base.total}>
                          <strong>{row.total}</strong>
                        </td>
                        {showTiebreak && (
                          <>
                            <td>{row.monthlyWins}</td>
                            {row.places
                              .slice(0, placeColumns)
                              .map((count, i) => (
                                <td key={i}>{count}</td>
                              ))}
                          </>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className={base.tools}>
                <button
                  className="secondary"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {page + 1} de {pages}
                </span>
                <button
                  className="secondary"
                  disabled={page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="muted">
            No hay participantes con puntos registrados para estos filtros.
          </p>
        )}
      </section>
      <EventDialog
        id="member-point-rules"
        title="Cómo se calculan los puntos"
        triggerLabel="Cómo se calculan los puntos"
      >
        <p>
          Participación: 1 punto por foto. Puestos en Master del primero al
          tercero: 20, 15 y 10 puntos. En divisiones A a C del primero al
          quinto: 20, 15, 10, 5 y 3 puntos. Foto del mes: 5 puntos adicionales.
        </p>
        <p>
          Desempate: victorias de Foto del mes, luego primeros a últimos puestos
          premiados. Si persiste la igualdad, comparten puesto.
        </p>
        <p>Los puntos se registran cuando administración finaliza el evento.</p>
      </EventDialog>
    </div>
  );
}
function MemberPhoto({ photo }: { photo: MemberTableView["photos"][number] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <article className={styles.photo}>
      <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>
          <PhotoPreview photo={photo} />
          <span>
            <strong>{photo.title}</strong>
            <small>
              División {photo.division} ·{" "}
              {photo.category === "bw" ? "Blanco y negro" : "Color"} ·{" "}
              {photo.place ? `${photo.place}.º puesto` : "Sin premio"}
              {photo.monthlyBonus > 0 ? " · Foto del mes" : ""}
            </small>
          </span>
          <span className={styles.photoTotal}>
            {photo.total}
            <small>puntos</small>
          </span>
        </summary>
        {expanded && (
          <>
            {photo.previewUrl && (
              <PhotoInspection
                photo={{
                  id: photo.id,
                  src: photo.previewUrl,
                  title: photo.title,
                  division: photo.division,
                  category: photo.category,
                  place: photo.place,
                  context: photo.eventTitle ?? undefined,
                }}
              />
            )}
            <PointComposition value={photo} />
            <PhotoComments entryId={photo.id} />
          </>
        )}
      </details>
    </article>
  );
}
function PhotoComments({ entryId }: { entryId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: MemberCommentsView | null;
    error: string;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let stopped = false;
    const timer = setTimeout(() => controller.abort(), 10_000);
    void (async () => {
      try {
        const response = await fetch(
          `/api/tablas/fotos/${entryId}/comentarios`,
          { cache: "no-store", signal: controller.signal },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            data.error ?? "No fue posible cargar los comentarios.",
          );
        if (!stopped) setState({ data, error: "" });
      } catch (error) {
        if (!stopped)
          setState({
            data: null,
            error: controller.signal.aborted
              ? "La consulta tardó demasiado. Intenta de nuevo."
              : error instanceof Error
                ? error.message
                : "No fue posible cargar los comentarios.",
          });
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [entryId, attempt]);
  return (
    <section className={styles.comments} aria-label="Comentarios de jueces">
      <h4>Comentarios de jueces</h4>
      {!state && <p role="status">Cargando comentarios…</p>}
      {state?.error && (
        <>
          <p role="alert">{state.error}</p>
          <button
            className="secondary"
            onClick={() => {
              setState(null);
              setAttempt(attempt + 1);
            }}
          >
            Reintentar
          </button>
        </>
      )}
      {state?.data?.rounds.length === 0 && (
        <p className="muted">Sin comentarios registrados.</p>
      )}
      {state?.data?.rounds.map((round) => (
        <div key={round.round}>
          <h5>
            Ronda {round.round} ·{" "}
            {
              {
                elimination: "Eliminación",
                placement: "Definición de puestos",
                tie: "Desempate",
              }[round.kind]
            }
          </h5>
          {round.comments.map((comment, index) => (
            <blockquote key={index}>{comment}</blockquote>
          ))}
        </div>
      ))}
    </section>
  );
}
