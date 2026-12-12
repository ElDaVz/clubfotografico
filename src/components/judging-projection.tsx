"use client";
import { useSyncExternalStore } from "react";
import { JudgingPhoto, useJudging } from "./judging-shared";
import styles from "./judging.module.css";
import { MonthlySelection } from "./monthly-selection";
function Screen({ eventId, code }: { eventId: string; code: string }) {
  const { view, error } = useJudging(eventId, { code });
  const results = view?.results;
  if (view?.monthly && !error)
    return (
      <main className={styles.monthlyProjection} id="contenido">
        <MonthlySelection
          eventId={eventId}
          monthly={view.monthly}
          code={code}
        />
      </main>
    );
  return (
    <main className={styles.projection} id="contenido">
      <div className={styles.exhibition}>
        {error ? (
          <div className={styles.scene}>
            <h1>Proyección en espera</h1>
            <p role="alert">{error}</p>
          </div>
        ) : view?.photo ? (
          <JudgingPhoto
            key={`photo-${view.round?.id}-${view.photo.id}`}
            eventId={eventId}
            photo={view.photo}
            code={code}
            zoomControls={false}
          />
        ) : results ? (
          <section
            className={styles.resultScene}
            aria-label="Resultados de la ronda"
            key={`${view.round?.id}-${results.page}`}
          >
            <header>
              <p className={styles.kicker}>
                Ronda {view.round?.number} terminada
              </p>
              <h1>Resultados</h1>
              <p>
                {results.decided
                  ? "Resultado confirmado"
                  : "Pendiente de decisión administrativa"}
              </p>
            </header>
            <div className={styles.resultGrid}>
              {results.photos.map((p) => (
                <figure key={p.id}>
                  <JudgingPhoto
                    eventId={eventId}
                    photo={{ id: p.id }}
                    code={code}
                    thumbnail
                    zoomControls={false}
                  />
                  <figcaption>
                    <strong>
                      {p.total}
                      <small> puntos</small>
                    </strong>
                    {p.tied && <span>Empate</span>}
                    {p.place !== null && <span>{p.place}.º puesto</span>}
                    {p.advances === true && <span>Clasificada</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className={styles.compact}>
              Página {results.page + 1} de {results.pages} · {results.count}{" "}
              fotografías
            </p>
          </section>
        ) : (
          <div
            className={styles.scene}
            key={`${view?.division ?? "waiting"}-${view?.round?.id ?? "start"}`}
          >
            <p className={styles.kicker}>Club Fotográfico Quetzaltenango</p>
            <h1>
              {view?.division
                ? `División ${view.division}`
                : "Una mirada. Muchas historias."}
            </h1>
            <p>{view?.theme || "Preparando la siguiente ronda"}</p>
            <span className={styles.waitDots} aria-hidden="true" />
          </div>
        )}
      </div>
      <aside className={styles.statusRail} aria-label="Estado de la ronda">
        <div>
          <p className={styles.kicker}>En proyección</p>
          <h2>
            {view?.division ? `División ${view.division}` : "Juzgamiento"}
          </h2>
          <p>{view?.round ? `Ronda ${view.round.number}` : "Preparación"}</p>
        </div>
        <div className={styles.railScore}>
          {view?.photo && !error ? (
            <>
              <p>
                Fotografía {view.round?.index}{" "}
                <span>de {view.round?.count}</span>
              </p>
              {view.revealedTotal !== null ? (
                <div key={`reveal-${view.round?.id}-${view.photo.id}`}>
                  <p
                    className={styles.scoreTotal}
                    aria-label="Total de la fotografía"
                  >
                    {view.revealedTotal}
                    <small> / 15</small>
                  </p>
                  <p>Punteo revelado</p>
                </div>
              ) : (
                <>
                  <div
                    className={styles.voteDots}
                    aria-label={`${view.confirmed} de 3 votos confirmados`}
                  >
                    {[0, 1, 2].map((i) => (
                      <span key={i} data-confirmed={i < view.confirmed} />
                    ))}
                  </div>
                  <p>{view.confirmed}/3 votos confirmados</p>
                </>
              )}
            </>
          ) : (
            <p>{results ? "Ronda completada" : "En espera"}</p>
          )}
        </div>
        <div className={styles.progressBlock}>
          <label htmlFor="round-progress">Progreso de ronda</label>
          <strong>{view?.progress ?? 0}%</strong>
          <progress id="round-progress" max={100} value={view?.progress ?? 0} />
          <p>{results ? "Resultados en pantalla" : "Avance por fotografías"}</p>
        </div>
      </aside>
    </main>
  );
}
export function JudgingProjection({ eventId }: { eventId: string }) {
  const code = useSyncExternalStore(
    (notify) => {
      window.addEventListener("hashchange", notify);
      return () => window.removeEventListener("hashchange", notify);
    },
    () => window.location.hash.slice(1),
    () => "",
  );
  return code ? (
    <Screen eventId={eventId} code={code} />
  ) : (
    <main className={styles.scene} id="contenido">
      <h1>Proyección en espera</h1>
      <p>Abre la proyección desde administración.</p>
    </main>
  );
}
