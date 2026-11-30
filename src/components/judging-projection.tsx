"use client";
import { useSyncExternalStore, useRef } from "react";
import { JudgingPhoto, useJudging } from "./judging-shared";
import styles from "./judging.module.css";
function Screen({ eventId, code }: { eventId: string; code: string }) {
  const { view, error } = useJudging(eventId, { code });
  const root = useRef<HTMLDivElement>(null);
  return (
    <main ref={root} className={styles.projection} id="contenido">
      <header className={styles.header}>
        <p>
          {view?.division ? `División ${view.division}` : "Club Fotográfico"}
          {view?.round ? ` · Ronda ${view.round.number}` : ""}
        </p>
        <button
          className="secondary"
          onClick={() => void root.current?.requestFullscreen().catch(() => {})}
        >
          Pantalla completa
        </button>
      </header>
      {error ? (
        <p role="alert">{error}</p>
      ) : view?.photo ? (
        <JudgingPhoto
          key={`${view.round?.id}-${view.photo.id}`}
          eventId={eventId}
          photo={view.photo}
          bubbles={view.bubbles}
          code={code}
        />
      ) : (
        <p>Esperando la siguiente ronda.</p>
      )}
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
    <p className="container">
      Abre el enlace de proyección generado por el administrador.
    </p>
  );
}
