"use client";
import { useSyncExternalStore } from "react";
import { JudgingPhoto, useJudging } from "./judging-shared";
import styles from "./judging.module.css";
import { MonthlySelection } from "./monthly-selection";
import { JudgingProjectionStage } from "./judging-projection-stage";
function Screen({ eventId, code }: { eventId: string; code: string }) {
  const { view, error, errorStatus } = useJudging(eventId, { code });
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
    <JudgingProjectionStage
      view={view}
      error={error}
      errorStatus={errorStatus}
      renderPhoto={(photo, thumbnail) => (
        <JudgingPhoto
          eventId={eventId}
          photo={photo}
          nextPhotoId={view?.nextPhotoId}
          code={code}
          thumbnail={thumbnail}
          projection
          zoomControls={false}
        />
      )}
    />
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
