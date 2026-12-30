"use client";

import type { JudgingView } from "../modules/judging/service";
import { JudgingPhoto } from "./judging-shared";
import { JudgingProjectionStage } from "./judging-projection-stage";
import { MonthlySelection } from "./monthly-selection";
import styles from "./judging-preparation.module.css";

export function JudgingLivePhoto({
  eventId,
  view,
}: {
  eventId: string;
  view: JudgingView;
}) {
  return (
    <section className={styles.card} aria-label="Fotografía en juzgamiento">
      <header className={styles.photoHeader}>
        <div>
          <h2>División {view.division}</h2>
          <p>
            Ronda {view.round?.number} ·{" "}
            {view.round?.kind === "tie"
              ? "Desempate"
              : view.round?.kind === "placement"
                ? "Definición de puestos"
                : "Eliminación"}
          </p>
        </div>
        <span className={styles.photoCount}>
          Foto {view.round?.index} de {view.round?.count}
        </span>
      </header>
      <div className={styles.livePhoto}>
        <JudgingPhoto
          key={`${view.round?.id}-${view.photo?.id}`}
          eventId={eventId}
          photo={view.photo}
          nextPhotoId={view.nextPhotoId}
        />
      </div>
      <div className={styles.roundTotal}>
        <div>
          <p>Total · Ronda {view.round?.number}</p>
          <p>
            {view.round?.state === "revealed"
              ? "Total revelado al público"
              : "Votación en curso"}
          </p>
        </div>
        <strong aria-label="Total de la fotografía en administración">
          {view.admin?.currentTotal ?? 0}
          <small> / 15</small>
        </strong>
      </div>
      <progress
        className={styles.progress}
        aria-label="Avance de la ronda"
        value={view.round?.index ?? 0}
        max={view.round?.count ?? 1}
      />
    </section>
  );
}

export function JudgingLiveProjection({
  eventId,
  view,
  projectionOpen,
  error,
}: {
  eventId: string;
  view: JudgingView;
  projectionOpen: boolean;
  error: string;
}) {
  return (
    <section className={styles.card} aria-labelledby="live-projection">
      <header className={styles.previewHeader}>
        <h2 id="live-projection">Pantalla pública</h2>
        <span className={styles.chip} data-open={projectionOpen}>
          {projectionOpen ? "Proyección abierta" : "Sin abrir"}
        </span>
      </header>
      <div className={styles.mini} aria-label="Vista previa de proyección">
        {view.monthly && !error ? (
          <div className={styles.monthlyMini} aria-hidden="true" inert>
            <MonthlySelection
              eventId={eventId}
              monthly={{
                ...view.monthly,
                candidates: view.monthly.candidates.map(({ id, label }) => ({
                  id,
                  label,
                })),
              }}
            />
          </div>
        ) : (
          <JudgingProjectionStage
            embedded
            view={view}
            error={error}
            renderPhoto={(photo, thumbnail) => (
              <JudgingPhoto
                eventId={eventId}
                photo={{ id: photo.id }}
                thumbnail={thumbnail}
                projection
                zoomControls={false}
              />
            )}
          />
        )}
      </div>
      <p className={styles.previewNote}>Lo que verá el público ahora mismo.</p>
    </section>
  );
}
