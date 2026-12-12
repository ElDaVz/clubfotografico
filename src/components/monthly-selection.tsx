"use client";

import { useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import { JudgingPhoto } from "./judging-shared";
import { EventDialog } from "./event-dialog";
import styles from "./judging.module.css";
import { ActionIcon } from "./action-icon";

type Monthly = NonNullable<JudgingView["monthly"]>;
export function MonthlySelection({
  eventId,
  monthly,
  code,
  assignmentId,
  busy = false,
  error,
  onAction,
}: {
  eventId: string;
  monthly: Monthly;
  code?: string;
  assignmentId?: string;
  busy?: boolean;
  error?: string;
  onAction?: (
    action: string,
    extra?: Record<string, unknown>,
  ) => Promise<boolean>;
}) {
  const [localFocus, setLocalFocus] = useState<string | null>(null);
  const [localInspect, setLocalInspect] = useState(false);
  const controls = Boolean(onAction || assignmentId);
  const focusedId =
    monthly.winnerId ?? (assignmentId ? localFocus : null) ?? monthly.focusedId;
  const index = Math.max(
    0,
    monthly.candidates.findIndex((p) => p.id === focusedId),
  );
  const photo = monthly.candidates[index];
  const count = monthly.candidates.length;
  const inspecting =
    Boolean(monthly.winnerId) ||
    (assignmentId ? localInspect : monthly.inspecting);
  function present(id: string, inspect = false) {
    if (onAction)
      void onAction("monthly-present", { entryId: id, inspecting: inspect });
    else {
      setLocalFocus(id);
      setLocalInspect(inspect);
    }
  }
  return (
    <section
      className={`${styles.monthly} ${inspecting ? styles.monthlyInspect : ""}`}
      aria-label="Elección de Foto del mes"
    >
      <header className={styles.monthlyHeader}>
        <p className={styles.kicker}>Un reconocimiento a la fotografía</p>
        <h2>Foto del mes</h2>
        <p role="status">
          {monthly.winnerId
            ? "La fotografía elegida"
            : count === 1
              ? "La candidata"
              : "Las candidatas"}
        </p>
      </header>
      <div className={styles.monthlySpotlight} key={photo.id}>
        <JudgingPhoto
          eventId={eventId}
          photo={photo}
          code={code}
          assignmentId={assignmentId}
          zoomControls={controls && inspecting}
        />
        <p className={styles.monthlyCaption}>
          {monthly.winnerId ? "Foto del mes · " : ""}
          {photo.label}
        </p>
        {photo.title && (
          <p className={styles.compact}>
            {photo.title} · {photo.code}
          </p>
        )}
      </div>
      {controls && !monthly.winnerId && (
        <div
          className={styles.monthlyControls}
          role="group"
          aria-label="Carrusel de candidatas"
        >
          {count > 1 && (
            <>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  present(monthly.candidates[(index + count - 1) % count].id)
                }
              >
                <ActionIcon name="previous" /> Anterior candidata
              </button>
              <span>
                {index + 1} / {count}
              </span>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  present(monthly.candidates[(index + 1) % count].id)
                }
              >
                Siguiente candidata <ActionIcon name="next" />
              </button>
            </>
          )}
          <button
            disabled={busy}
            onClick={() => present(photo.id, !inspecting)}
          >
            <ActionIcon name="inspect" />{" "}
            {inspecting ? "Ver candidatas" : "Inspeccionar fotografía"}
          </button>
        </div>
      )}
      {!inspecting && (
        <div className={styles.monthlyCandidates}>
          {monthly.candidates.map((p) => (
            <figure key={p.id} data-active={p.id === photo.id}>
              <JudgingPhoto
                eventId={eventId}
                photo={p}
                code={code}
                assignmentId={assignmentId}
                thumbnail
                zoomControls={false}
              />
              <figcaption>
                {controls ? (
                  <button
                    className="secondary"
                    aria-pressed={p.id === photo.id}
                    disabled={busy}
                    onClick={() => present(p.id)}
                  >
                    {p.label}
                  </button>
                ) : (
                  <span>{p.label}</span>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {onAction && !monthly.winnerId && (
        <EventDialog
          key={`select-${photo.id}`}
          id={`monthly-winner-${photo.id}`}
          title={`¿Elegir ${photo.label.toLocaleLowerCase("es")}?`}
          triggerLabel="Elegir como Foto del mes"
          triggerIcon={<ActionIcon name="trophy" />}
          busy={busy}
        >
          <JudgingPhoto
            eventId={eventId}
            photo={photo}
            thumbnail
            zoomControls={false}
          />
          <p>
            <strong>
              {photo.title} · {photo.code}
            </strong>
          </p>
          <p>
            Confirma la elección de los tres jueces. Esta decisión es
            definitiva.
          </p>
          <p>Bonus de liga: +5 puntos al finalizar.</p>
          <button
            disabled={busy}
            onClick={(e) => {
              const dialog = e.currentTarget.closest("dialog");
              void onAction("monthly-select", {
                entryId: photo.id,
                confirm: true,
              }).then((saved) => {
                if (saved) dialog?.close();
              });
            }}
          >
            Confirmar Foto del mes
          </button>
          {error && <p role="alert">{error}</p>}
        </EventDialog>
      )}
      {monthly.winnerId && (
        <p className={styles.monthlyClosing}>
          Una mirada que representa este mes.
        </p>
      )}
    </section>
  );
}
