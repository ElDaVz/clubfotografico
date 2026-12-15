"use client";

import { canEditJudgePanel } from "../modules/judging/panel-policy";
import { useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import { EventDialog } from "./event-dialog";
import { JudgingIcon } from "./judging-shared";
import { JudgingProjectionStage } from "./judging-projection-stage";
import styles from "./judging-preparation.module.css";

export function PreparationIcon({
  name,
}: {
  name: "back" | "refresh" | "copy";
}) {
  const paths = {
    back: "m12 19-7-7 7-7M19 12H5",
    refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
    copy: "M8 8h13v13H8z M16 8V3H3v13h5",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function JudgingPreparation({
  view,
  judges,
  busy,
  projectionOpen,
  secret,
  act,
  onHideCode,
  notify,
  errorMessage,
}: JudgePanelProps & { projectionOpen: boolean }) {
  const admin = view.admin!;
  const preparation = admin.preparation!;
  const canEditPanel = canEditJudgePanel({...view, completed: admin.completed});
  const entered = admin.panel.filter((judge) => judge.joined).length;
  const checks = [
    {
      label: "Jueces asignados",
      value: `${admin.panel.length}/3`,
      ready: admin.panel.length === 3,
    },
    {
      label: "Jueces que ingresaron",
      value: `${entered}/3`,
      ready: entered === 3,
    },
    {
      label: "Inscripciones cerradas",
      value: preparation.submissionClosed ? "Sí" : "No",
      ready: preparation.submissionClosed,
    },
    {
      label: "Cargas pendientes",
      value: String(preparation.pendingCount),
      ready: preparation.pendingCount === 0,
    },
    {
      label: "Fotografías listas",
      value: `${preparation.readyCount}/${preparation.photoCount}`,
      ready: preparation.readyCount === preparation.photoCount,
    },
  ];
  const missing: string[] = [];
  if (admin.panel.length < 3) missing.push("completar el panel de jueces");
  const waiting = admin.panel.length - entered;
  if (waiting)
    missing.push(`ingreso de ${waiting} ${waiting === 1 ? "juez" : "jueces"}`);
  if (!preparation.submissionClosed) missing.push("cierre de inscripciones");
  if (preparation.pendingCount) missing.push("finalizar las cargas pendientes");
  if (
    preparation.readyCount < preparation.photoCount &&
    !preparation.pendingCount
  )
    missing.push("preparar las fotografías");
  return (
    <>
      <div className={styles.grid}>
        <JudgingJudgePanel
          view={view}
          judges={judges}
          busy={busy}
          secret={secret}
          act={act}
          onHideCode={onHideCode}
          notify={notify}
          errorMessage={errorMessage}
        />
        <div className={styles.right}>
          <section
            className={styles.card}
            aria-labelledby="preparation-checklist"
          >
            <h2 id="preparation-checklist">Antes de iniciar</h2>
            <ul className={styles.checklist}>
              {checks.map((check) => (
                <li key={check.label} data-ready={check.ready}>
                  <span className={styles.mark} aria-hidden="true">
                    {check.ready && <JudgingIcon name="check" />}
                  </span>
                  <span>{check.label}</span>
                  <em>{check.value}</em>
                </li>
              ))}
              <li data-ready={projectionOpen}>
                <span className={styles.mark} aria-hidden="true">
                  {projectionOpen && <JudgingIcon name="check" />}
                </span>
                <span>
                  Proyección <small>(opcional)</small>
                </span>
                <em>{projectionOpen ? "Abierta" : "Sin abrir"}</em>
              </li>
            </ul>
          </section>
          <section
            className={styles.card}
            aria-labelledby="preparation-projection"
          >
            <header className={styles.previewHeader}>
              <h2 id="preparation-projection">Pantalla pública</h2>
              <span className={styles.chip} data-open={projectionOpen}>
                {projectionOpen ? "Proyección abierta" : "Sin abrir"}
              </span>
            </header>
            <div
              className={styles.mini}
              aria-label="Vista previa de proyección"
            >
              <JudgingProjectionStage
                embedded
                view={null}
                renderPhoto={() => null}
              />
            </div>
            <p className={styles.previewNote}>
              Así se verá la preparación en la pantalla pública.
            </p>
          </section>
        </div>
      </div>
      <div className={styles.bar} aria-label="Inicio del evento">
        <p>
          {preparation.canStart ? (
            <>
              <b>Todo listo.</b> Puedes iniciar el evento.
            </>
          ) : (
            <>
              <b>Aún no se puede iniciar.</b> Falta: {missing.join("; ")}.
            </>
          )}
        </p>
        <button
          type="button"
          disabled={busy || !preparation.canStart}
          onClick={() => void act("start")}
        >
          Iniciar evento
        </button>
      </div>
    </>
  );
}

type JudgePanelProps = {
  view: JudgingView;
  judges: { id: string; firstName: string; lastName: string }[];
  busy: boolean;
  secret: { assignmentId: string; value: string } | null;
  act: (action: string, extra?: Record<string, unknown>) => Promise<boolean>;
  onHideCode: () => void;
  notify: (message: string, failed?: boolean) => void;
  errorMessage: string;
};

export function JudgingJudgePanel({
  view,
  judges,
  busy,
  secret,
  act,
  onHideCode,
  notify,
  errorMessage,
}: JudgePanelProps) {
  const [dialogAttempt, setDialogAttempt] = useState<string | null>(null);
  const admin = view.admin!;
  const canEditPanel = canEditJudgePanel({...view, completed: admin.completed});
  const entered = admin.panel.filter((judge) => judge.joined).length;
  return (
    <section className={styles.card} aria-labelledby="event-judges">
      <h2 id="event-judges">
        Panel de jueces <small>· {entered}/3 ingresaron</small>
      </h2>
      <ul className={styles.judges}>
        {admin.panel.map((judge) => (
          <li
            key={judge.id}
            className={styles.judge}
            data-entered={judge.joined}
            data-voting={Boolean(view.photo)}
            data-voted={Boolean(view.photo && judge.voted)}
          >
            <span className={styles.avatar} aria-hidden="true">
              {judge.name.trim().charAt(0).toLocaleUpperCase("es")}
            </span>
            <div className={styles.identity}>
              <b>{judge.name}</b>
              <span className={styles.status}>
                <i aria-hidden="true" />
                {view.photo
                  ? judge.voted
                    ? "Voto confirmado"
                    : "Voto pendiente"
                  : judge.joined
                    ? "Ingresó"
                    : "Esperando ingreso"}
              </span>
            </div>
            {view.photo && (
              <strong
                className={styles.voteScore}
                aria-label={`Punteo de ${judge.name}`}
              >
                {judge.score ?? "—"}
                <small>/ 5</small>
              </strong>
            )}
            {view.state !== "finished" && (
              <div className={styles.actions}>
                <EventDialog
                  id={`regenerate-${judge.id}`}
                  title="Regenerar código"
                  triggerLabel="Nuevo código"
                  triggerIcon={<PreparationIcon name="refresh" />}
                  triggerClassName={styles.secondary}
                  busy={busy}
                  onDismiss={() => setDialogAttempt(null)}
                >
                  <p>
                    Se cerrarán las sesiones de {judge.name}. Sus votos se
                    conservarán.
                  </p>
                  {dialogAttempt === `regenerate-${judge.id}` &&
                    errorMessage && <p role="alert">{errorMessage}</p>}
                  <button
                    disabled={busy}
                    onClick={(event) => {
                      setDialogAttempt(`regenerate-${judge.id}`);
                      const dialog = event.currentTarget.closest("dialog");
                      void act("regenerate", { assignmentId: judge.id }).then(
                        (saved) => {
                          if (saved) dialog?.close();
                        },
                      );
                    }}
                  >
                    Regenerar código
                  </button>
                </EventDialog>
                {canEditPanel && (
                  <EventDialog
                    id={`remove-${judge.id}`}
                    title={`¿Quitar a ${judge.name} del evento?`}
                    triggerLabel="Quitar del evento"
                    triggerClassName={styles.remove}
                    busy={busy}
                    destructive
                    onDismiss={() => setDialogAttempt(null)}
                  >
                    <p>
                      Perderá su acceso a este evento. Podrás volver a asignarlo
                      desde el panel de jueces.
                    </p>
                    {dialogAttempt === `remove-${judge.id}` && errorMessage && (
                      <p role="alert">{errorMessage}</p>
                    )}
                    <button
                      className={styles.confirmRemove}
                      disabled={busy}
                      onClick={(event) => {
                        setDialogAttempt(`remove-${judge.id}`);
                        const dialog = event.currentTarget.closest("dialog");
                        void act("remove", { assignmentId: judge.id }).then(
                          (saved) => {
                            if (saved) dialog?.close();
                          },
                        );
                      }}
                    >
                      Quitar del evento
                    </button>
                  </EventDialog>
                )}
              </div>
            )}
            {secret?.assignmentId === judge.id && (
              <div className={styles.code}>
                <label>
                  Código individual · {judge.name}
                  <input
                    readOnly
                    value={secret.value}
                    onFocus={(event) => event.target.select()}
                  />
                </label>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={async (event) => {
                      const input = event.currentTarget
                        .closest(`.${styles.code}`)
                        ?.querySelector("input");
                      try {
                        await navigator.clipboard.writeText(secret.value);
                        notify("Código copiado.");
                      } catch {
                        input?.focus();
                        input?.select();
                        notify(
                          "No fue posible copiar. Selecciona el código y cópialo manualmente.",
                          true,
                        );
                      }
                    }}
                  >
                    <PreparationIcon name="copy" />
                    Copiar
                  </button>
                  <button
                    type="button"
                    className={styles.remove}
                    onClick={onHideCode}
                  >
                    Ocultar código
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!admin.panel.length && (
        <p className={styles.empty}>
          Asigna tres jueces para preparar el evento.
        </p>
      )}
      {canEditPanel && admin.panel.length < 3 && (
        <form
          className={styles.assign}
          onSubmit={(event) => {
            event.preventDefault();
            void act("assign", {
              judgeId: new FormData(event.currentTarget).get("judgeId"),
            });
          }}
        >
          <label>
            Juez
            <select name="judgeId" required disabled={busy}>
              <option value="">Selecciona un juez</option>
              {judges
                .filter(
                  (judge) =>
                    !admin.panel.some(
                      (assigned) => assigned.judgeId === judge.id,
                    ),
                )
                .map((judge) => (
                  <option key={judge.id} value={judge.id}>
                    {judge.firstName} {judge.lastName}
                  </option>
                ))}
            </select>
          </label>
          <button disabled={busy}>Asignar y generar código</button>
        </form>
      )}
    </section>
  );
}
