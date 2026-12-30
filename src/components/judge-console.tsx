"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { EventDialog } from "./event-dialog";
import {
  JudgingPhoto,
  JudgingIcon,
  judgingRequest,
  useJudging,
  useJudgingWrite,
} from "./judging-shared";
import type { JudgingView } from "../modules/judging/service";
import styles from "./judging.module.css";
import { MonthlySelection } from "./monthly-selection";
function Ballot({
  view,
  refresh,
  ready,
  connected,
}: {
  view: JudgingView;
  refresh: () => Promise<JudgingView | null>;
  ready: boolean;
  connected: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null),
    [comment, setComment] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState<number | null>(null);
  const pending = useRef(false);
  const write = useJudgingWrite(
    `${view.eventId}-${view.judge!.id}-${view.round!.id}-${view.photo!.id}`,
  );
  async function vote(button: HTMLButtonElement) {
    if (pending.current || !ready || !connected) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const dialog = button.closest("dialog");
    try {
      await write(
        `/api/judging/${view.eventId}/vote`,
        {
          roundId: view.round!.id,
          entryId: view.photo!.id,
          score: selected,
          comment,
        },
        { "x-judge-assignment": view.judge!.id },
      );
      setSaved(selected);
      dialog?.close();
      await refresh();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "No fue posible guardar.");
      await refresh();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (view.myVote || saved !== null)
    return (
      <section className={styles.voteSuccess} aria-label="Voto confirmado">
        <div className={styles.checkmark}>
          <JudgingIcon name="check" />
        </div>
        <h2>Voto registrado</h2>
        <p className={styles.confirmedScore}>
          {view.myVote?.score ?? saved}
          <small> / 5</small>
        </p>
        <p className={styles.waiting} role="status">
          <span className={styles.waitDots} aria-hidden="true" />
          {view.round?.state === "revealed"
            ? "Esperando siguiente fotografía"
            : view.confirmed === 3
              ? "Esperando revelación del administrador"
              : "Esperando a los demás jueces"}
        </p>
      </section>
    );
  if (view.round?.state !== "open")
    return <p role="status">Espera al administrador.</p>;
  return (
    <section className={styles.card}>
      <h2>Tu punteo</h2>
      <div className={styles.scores} role="group" aria-label="Punteo">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={selected === n}
            onClick={() => setSelected(n)}
            disabled={busy || !ready || !connected}
          >
            {n}
          </button>
        ))}
      </div>
      <label>
        Comentario <span className="muted">(opcional)</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={2000}
          rows={3}
          disabled={busy || !ready || !connected}
        />
      </label>
      {selected !== null && ready && (
        <EventDialog
          id="confirm-vote"
          title={`¿Confirmar voto de ${selected} ${selected === 1 ? "punto" : "puntos"}?`}
          triggerLabel="Revisar voto"
          busy={busy}
        >
          <p>
            Juez: <strong>{view.judge?.name}</strong>
          </p>
          <p>
            <strong>{selected} / 5</strong>
          </p>
          {comment.trim() && <blockquote>{comment}</blockquote>}
          <p>El punteo y el comentario quedarán definitivos.</p>
          <button
            type="button"
            disabled={busy || !ready || !connected}
            onClick={(e) => void vote(e.currentTarget)}
          >
            {busy ? "Guardando…" : "Confirmar voto"}
          </button>
          <p role="alert">{error}</p>
        </EventDialog>
      )}
    </section>
  );
}

function JudgeWorkspace({
  view,
  assignmentId,
  refresh,
  connected,
}: {
  view: JudgingView;
  assignmentId: string;
  refresh: () => Promise<JudgingView | null>;
  connected: boolean;
}) {
  const [ready, setReady] = useState(false);
  return (
    <div className={styles.judgeWorkspace}>
      <JudgingPhoto
        eventId={view.eventId}
        photo={view.photo}
        nextPhotoId={view.nextPhotoId}
        assignmentId={assignmentId}
        zoomControls={false}
        onReadyChange={setReady}
      />
      <Ballot
        view={view}
        refresh={refresh}
        ready={ready}
        connected={connected}
      />
    </div>
  );
}

export function JudgeConsole({
  eventId,
  assignmentId,
}: {
  eventId: string;
  assignmentId: string;
}) {
  const { view, error, refresh } = useJudging(eventId, { assignmentId });
  const router = useRouter();
  return (
    <main
      className={`container ${styles.shell}`}
      id="contenido"
      style={{ paddingBlock: "1.5rem" }}
    >
      <header className={styles.header}>
        <h1>
          {view?.monthly
            ? "Foto del mes"
            : view?.division
              ? `División ${view.division}`
              : "Juzgamiento"}
        </h1>
        <button
          className="secondary"
          onClick={async () => {
            await judgingRequest(
              "/api/judging/logout",
              {},
              { "x-judge-assignment": assignmentId },
            );
            router.replace("/ingresar");
            router.refresh();
          }}
        >
          Salir
        </button>
      </header>
      {view?.judge && (
        <p className={styles.compact}>
          Juez: <strong>{view.judge.name}</strong>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {view?.theme && (
        <p className="muted">
          {view.theme} · {view.category === "bw" ? "Blanco y negro" : "Color"}
        </p>
      )}
      {view?.round && (
        <p>
          Ronda {view.round.number} · Foto {view.round.index} de{" "}
          {view.round.count} · {view.confirmed}/3 votos
        </p>
      )}
      {view?.monthly ? (
        <MonthlySelection
          eventId={eventId}
          monthly={view.monthly}
          assignmentId={assignmentId}
        />
      ) : view?.photo ? (
        <JudgeWorkspace
          key={`${eventId}-${assignmentId}-${view.round?.id}-${view.photo.id}`}
          view={view}
          assignmentId={assignmentId}
          refresh={refresh}
          connected={!error}
        />
      ) : (
        !error && (
          <section className={styles.waitScene} role="status">
            <span className={styles.waitDots} aria-hidden="true" />
            <h2>Todo listo</h2>
            <p>Esperando a que el administrador inicie la siguiente ronda.</p>
          </section>
        )
      )}
    </main>
  );
}
