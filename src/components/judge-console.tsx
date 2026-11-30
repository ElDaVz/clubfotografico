"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { EventDialog } from "./event-dialog";
import { JudgingPhoto, judgingRequest, useJudging } from "./judging-shared";
import type { JudgingView } from "../modules/judging/service";
import styles from "./judging.module.css";
function Ballot({ view, refresh }: { view: JudgingView; refresh: () => void }) {
  const [selected, setSelected] = useState<number | null>(null),
    [comment, setComment] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const pending = useRef(false);
  async function vote(button: HTMLButtonElement) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const dialog = button.closest("dialog");
    try {
      await judgingRequest(
        `/api/judging/${view.eventId}/vote`,
        {
          roundId: view.round!.id,
          entryId: view.photo!.id,
          score: selected,
          comment,
        },
        { "x-judge-assignment": view.judge!.id },
      );
      setSaved(true);
      dialog?.close();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No fue posible guardar.");
      refresh();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (view.myVote || saved)
    return (
      <p className={styles.success} role="status">
        ✓ Voto registrado{view.myVote ? `: ${view.myVote.score} puntos` : ""}.
        Espera la siguiente fotografía.
      </p>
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
            disabled={busy}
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
          disabled={busy}
        />
      </label>
      {selected !== null && (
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
            disabled={busy}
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
        <h1>{view?.division ? `División ${view.division}` : "Juzgamiento"}</h1>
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
      {view?.photo ? (
        <>
          <JudgingPhoto
            key={`photo-${view.round?.id}-${view.photo.id}`}
            eventId={eventId}
            photo={view.photo}
            bubbles={view.bubbles}
            assignmentId={assignmentId}
            zoomControls={false}
          />
          <Ballot
            key={`ballot-${view.round?.id}-${view.photo.id}`}
            view={view}
            refresh={refresh}
          />
        </>
      ) : (
        !error && (
          <p className={styles.notice} role="status">
            Esperando a que el administrador inicie la siguiente ronda.
          </p>
        )
      )}
    </main>
  );
}
