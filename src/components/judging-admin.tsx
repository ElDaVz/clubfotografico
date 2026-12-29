"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import { EventDialog } from "./event-dialog";
import { competitionLabel } from "../modules/awards/annual";
import { JudgingIcon, useJudging, useJudgingWrite } from "./judging-shared";
import styles from "./judging.module.css";
import preparationStyles from "./judging-preparation.module.css";
import {
  JudgingPreparation,
  JudgingJudgePanel,
  PreparationIcon,
} from "./judging-preparation";
import { JudgingLivePhoto, JudgingLiveProjection } from "./judging-live";
import { MonthlySelection } from "./monthly-selection";
import {
  JudgingPlaces,
  JudgingHistory,
  JudgingComments,
} from "./judging-records";
type Tab = "live" | "places" | "rounds" | "comments";
type Judge = { id: string; firstName: string; lastName: string };
export function JudgingAdmin({
  eventId,
  title,
  judges,
  year,
  official,
}: {
  eventId: string;
  title: string;
  judges: Judge[];
  year: number;
  official: boolean;
}) {
  const { view, error, refresh } = useJudging(eventId, { administrator: true });
  const write = useJudgingWrite(eventId);
  const [saving, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [secret, setSecret] = useState<{
      value: string;
      assignmentId: string;
    } | null>(null);
  const busy = saving || Boolean(error && view);
  const [tab, setTab] = useState<Tab>("live");
  const projectionWindow = useRef<Window | null>(null);
  const [projectionOpen, setProjectionOpen] = useState(false);
  const preparing = view?.state === "preparing";
  function notify(text: string, failure = false) {
    setMessage(text);
    setFailed(failure);
  }
  useEffect(() => {
    if (!projectionOpen) return;
    const timer = setInterval(() => {
      if (!projectionWindow.current || projectionWindow.current.closed) {
        projectionWindow.current = null;
        setProjectionOpen(false);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [projectionOpen]);
  useEffect(() => {
    if (!message || failed || saving) return;
    const timer = setTimeout(() => setMessage(""), 2200);
    return () => clearTimeout(timer);
  }, [message, failed, saving]);
  const guard = useRef(false);
  const advanceRef = useRef<() => void>(() => {});
  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (guard.current || (error && action !== "prepare")) return false;
    guard.current = true;
    setBusy(true);
    setMessage("");
    setFailed(false);
    setSecret(null);
    try {
      const result = await write(`/api/admin/judging/${eventId}`, {
        action,
        revision: view?.revision,
        ...extra,
      });
      if (result.code)
        setSecret({
          value: result.code,
          assignmentId: result.assignmentId,
        });
      const messages: Record<string, string> = {
        prepare: "Panel preparado.",
        assign: "Juez asignado. Comparte su código.",
        remove: "Juez retirado del evento.",
        regenerate: "Código renovado. Comparte el nuevo código.",
        start: "Evento iniciado. Selecciona una división.",
        division: "División actualizada.",
        "monthly-start":
          "Candidatas a Foto del mes listas. Los jueces pueden deliberar.",
        "monthly-present": "Presentación de candidatas actualizada.",
        "monthly-select": "Foto del mes confirmada.",
        advance: "Proyección actualizada.",
        "next-round": "Resultado confirmado.",
        finish: official
          ? "Juzgamiento finalizado. Puntos registrados en la tabla privada."
          : "Juzgamiento finalizado. Este evento no suma puntos de liga.",
      };
      setMessage(messages[action] ?? "Cambio guardado.");
      await refresh();
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false;
      setFailed(true);
      setMessage(e instanceof Error ? e.message : "No fue posible guardar.");
      await refresh();
      return false;
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  async function openProjection() {
    if (guard.current || error || !view) return;
    setFailed(false);
    if (projectionWindow.current && !projectionWindow.current.closed) {
      projectionWindow.current.focus();
      setProjectionOpen(true);
      setMessage("Proyección abierta.");
      return;
    }
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setFailed(true);
      setMessage(
        "El navegador bloqueó la proyección. Permite las ventanas emergentes de este sitio e intenta de nuevo.",
      );
      return;
    }
    popup.opener = null;
    popup.document.title = "Proyección";
    popup.document.body.textContent = "Abriendo proyección…";
    projectionWindow.current = popup;
    guard.current = true;
    setBusy(true);
    setMessage("Abriendo proyección…");
    try {
      const result = await write(`/api/admin/judging/${eventId}`, {
        action: "projection",
        revision: view.revision,
      });
      if (popup.closed) {
        projectionWindow.current = null;
        setMessage(
          "La ventana de proyección se cerró. Puedes abrirla de nuevo.",
        );
      } else {
        popup.location.replace(
          `${window.location.origin}/proyeccion/${eventId}#${result.projectionCode}`,
        );
        setProjectionOpen(true);
        setMessage("Proyección abierta.");
      }
      await refresh();
    } catch (e) {
      if (!popup.closed) popup.close();
      projectionWindow.current = null;
      setProjectionOpen(false);
      if (e instanceof DOMException && e.name === "AbortError") return;
      setFailed(true);
      setMessage(
        e instanceof Error ? e.message : "No fue posible abrir la proyección.",
      );
      await refresh();
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  const canAdvance = Boolean(
    view?.round &&
      ["open", "revealed"].includes(view.round.state) &&
      view.confirmed === 3,
  );
  useEffect(() => {
    advanceRef.current = () => {
      if (canAdvance && !busy && tab === "live") void act("advance");
    };
  });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        !(e.key === "ArrowRight" || e.key === "Enter") ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      const t = e.target as HTMLElement;
      if (
        t.closest(
          "input,textarea,select,button,a,dialog,[contenteditable=true]",
        )
      )
        return;
      e.preventDefault();
      advanceRef.current();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const admin = view?.admin;
  const stateLabel =
    view?.state === "preparing"
      ? "Preparación"
      : view?.state === "active"
        ? "En curso"
        : view?.state === "finished"
          ? "Juzgamiento finalizado"
          : "Sin preparar";
  const currentClosed = view?.round?.state === "closed";
  const label = (id: string) => {
    const photo = admin?.snapshot.find((p) => p.id === id);
    return photo ? `${photo.title} · ${photo.code}` : "Foto";
  };
  return (
    <section
      className={`${styles.shell} ${styles.adminShell} ${preparationStyles.workspace}`}
      data-fixed-bar={tab === "live" && (preparing || Boolean(view?.photo))}
      aria-busy={busy}
    >
      <Link
        className={preparationStyles.back}
        href={`/admin/eventos/${eventId}`}
      >
        <PreparationIcon name="back" />
        Volver al evento
      </Link>
      <header className={`${styles.header} ${preparationStyles.heading}`}>
        <div>
          <p className="eyebrow">Modo evento · {stateLabel}</p>
          <h1>{title}</h1>
          {view && admin && (
            <div className={preparationStyles.chips}>
              <span
                className={preparationStyles.chip}
                data-open={view.state === "active"}
              >
                {stateLabel}
              </span>
              <span className={preparationStyles.chip}>
                {admin.preparation?.photoCount ?? admin.snapshot.length}{" "}
                {(admin.preparation?.photoCount ?? admin.snapshot.length) === 1
                  ? "fotografía"
                  : "fotografías"}
              </span>
            </div>
          )}
        </div>
        <div className={styles.row}>
          <Link href="/admin/jueces">Administrar jueces</Link>
          {view?.state === "finished" && (
            <Link href={`/admin/tablas?year=${year}`}>
              Consultar tabla e historial
            </Link>
          )}
          {view && view.state !== "finished" && (
            <button
              type="button"
              disabled={busy}
              aria-label="Abrir proyección"
              data-open={projectionOpen}
              onClick={() => void openProjection()}
            >
              <JudgingIcon name="live" />{" "}
              {projectionOpen ? "Proyección abierta" : "Abrir proyección"}
            </button>
          )}
        </div>
      </header>
      {message && (
        <p
          role={failed ? "alert" : "status"}
          className={!failed ? preparationStyles.toast : styles.actionStatus}
        >
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!view && (
        <button disabled={busy} onClick={() => void act("prepare")}>
          Preparar juzgamiento
        </button>
      )}
      {view && admin && (
        <>
          <nav
            className={styles.tabs}
            role="tablist"
            aria-label="Secciones del juzgamiento"
          >
            {(
              [
                { id: "live", text: "En vivo" },
                { id: "places", text: "Puestos" },
                { id: "rounds", text: "Rondas" },
                { id: "comments", text: "Comentarios" },
              ] as const
            ).map((item, index, items) => (
              <button
                key={item.id}
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={tab === item.id}
                aria-controls={`panel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  const next =
                    e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? items.length - 1
                        : (index +
                            (e.key === "ArrowRight" ? 1 : items.length - 1)) %
                          items.length;
                  setTab(items[next].id);
                  document.getElementById(`tab-${items[next].id}`)?.focus();
                }}
              >
                <JudgingIcon name={item.id} />
                {item.text}
              </button>
            ))}
          </nav>
          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            className={styles.shell}
          >
            {tab === "places" && (
              <JudgingPlaces
                eventId={eventId}
                admin={admin}
                competitions={view.competitions}
              />
            )}
            {tab === "rounds" && (
              <JudgingHistory
                admin={admin}
                activeRoundId={view.round?.id}
                competitions={view.competitions}
              />
            )}
            {tab === "comments" && (
              <JudgingComments
                eventId={eventId}
                admin={admin}
                competitions={view.competitions}
              />
            )}
            {tab === "live" && (
              <>
                {preparing
                  ? admin.preparation && (
                      <JudgingPreparation
                        view={view}
                        judges={judges}
                        busy={busy}
                        projectionOpen={projectionOpen}
                        secret={secret}
                        act={act}
                        onHideCode={() => setSecret(null)}
                        notify={notify}
                        errorMessage={failed ? message : ""}
                      />
                    )
                  : null}
                {!preparing && (
                  <div className={preparationStyles.grid}>
                    <div className={preparationStyles.right}>
                      {view.state === "active" &&
                        !view.monthly &&
                        (!view.division ||
                          admin.completed.includes(view.division)) && (
                          <section className={styles.card}>
                            <h2>
                              {view.isAnnual
                                ? "Selecciona la competencia anual"
                                : "Selecciona la división"}
                            </h2>
                            <div className={preparationStyles.divisionGrid}>
                              {view.competitions.map((d) => {
                                const count = admin.snapshot.filter(
                                  (p) => p.division === d,
                                ).length;
                                const label = view.isAnnual
                                  ? competitionLabel(d)
                                  : d;
                                return (
                                  <EventDialog
                                    key={d}
                                    id={`division-${d}`}
                                    title={`Iniciar ${view.isAnnual ? "" : "división "}${label}`}
                                    triggerLabel={
                                      admin.completed.includes(d)
                                        ? `${label} · Finalizada`
                                        : `${label} · ${count} fotos`
                                    }
                                    busy={busy || admin.completed.includes(d)}
                                  >
                                    <p>
                                      {count === 1
                                        ? "Esta única fotografía obtendrá el primer puesto automáticamente."
                                        : count === 0
                                          ? `No hay fotos elegibles. La ${view.isAnnual ? "competencia" : "división"} finalizará sin ganador.`
                                          : `Comenzará una ronda con ${count} fotografías.`}
                                    </p>
                                    <button
                                      disabled={busy}
                                      onClick={(e) => {
                                        const dialog =
                                          e.currentTarget.closest("dialog");
                                        void act("division", {
                                          division: d,
                                          confirmSingle: count === 1,
                                        }).then((saved) => {
                                          if (saved) dialog?.close();
                                        });
                                      }}
                                    >
                                      Confirmar inicio
                                    </button>
                                  </EventDialog>
                                );
                              })}
                              {official && (
                                <button
                                  disabled={busy || !admin.monthlyEligible}
                                  onClick={() => void act("monthly-start")}
                                >
                                  Foto del mes
                                </button>
                              )}
                            </div>
                            {official && !admin.monthlyEligible && (
                              <p className={styles.compact}>
                                {admin.completed.length <
                                view.competitions.length
                                  ? "Finaliza todas las divisiones para abrir Foto del mes."
                                  : admin.snapshot.length === 0
                                    ? "No hay fotografías participantes. El evento finalizará sin Foto del mes."
                                    : "Revisa los primeros puestos de las divisiones con fotografías para abrir Foto del mes."}
                              </p>
                            )}
                          </section>
                        )}
                      {view.monthly && (
                        <MonthlySelection
                          eventId={eventId}
                          monthly={view.monthly}
                          busy={busy}
                          error={failed ? message : undefined}
                          onAction={view.state === "active" ? act : undefined}
                        />
                      )}
                      {view.photo && (
                        <JudgingLivePhoto eventId={eventId} view={view} />
                      )}
                      {view.results && (
                        <section
                          className={styles.card}
                          aria-label="Control de resultados proyectados"
                        >
                          <h2>Resultados en proyección</h2>
                          <p>
                            {view.results.decided
                              ? "Resultado confirmado"
                              : "Pendiente de decisión"}{" "}
                            · {view.results.count} fotografías
                          </p>
                          <div className={styles.row}>
                            <button
                              className="secondary"
                              disabled={busy || view.results.page === 0}
                              onClick={() =>
                                void act("projection-page", {
                                  roundId: view.round!.id,
                                  page: view.results!.page - 1,
                                })
                              }
                            >
                              Página anterior en proyección
                            </button>
                            <span>
                              Página {view.results.page + 1} de{" "}
                              {view.results.pages}
                            </span>
                            <button
                              className="secondary"
                              disabled={
                                busy ||
                                view.results.page + 1 >= view.results.pages
                              }
                              onClick={() =>
                                void act("projection-page", {
                                  roundId: view.round!.id,
                                  page: view.results!.page + 1,
                                })
                              }
                            >
                              Página siguiente en proyección
                            </button>
                          </div>
                        </section>
                      )}
                      {currentClosed && (
                        <section className={styles.card}>
                          <h2>Ronda terminada</h2>
                          <p>
                            Revisa los resultados e inicia la siguiente etapa.
                          </p>
                          <RoundTotals view={view} />
                          <button
                            className="secondary"
                            onClick={() => setTab("rounds")}
                          >
                            Ver tabla completa
                          </button>
                          {admin.summary?.cutoff !== null &&
                            admin.summary?.cutoff !== undefined && (
                              <p>
                                Mediana: <strong>{admin.summary.cutoff}</strong>
                                {admin.summary.medianDecision?.next &&
                                  ` · Avanzarían ${admin.summary.medianDecision.next.entries.length} fotos`}
                              </p>
                            )}
                          {admin.summary?.medianKeepsAll && (
                            <p className={styles.notice}>
                              Ninguna foto quedaría eliminada con una nueva
                              ronda por mediana.
                            </p>
                          )}
                          {admin.summary?.medianError && (
                            <p className="muted">{admin.summary.medianError}</p>
                          )}
                          {admin.summary?.decision.next?.kind === "tie" && (
                            <p className={styles.notice}>
                              Se necesita desempatar:{" "}
                              {admin.summary.decision.next.entries
                                .map(label)
                                .join(", ")}
                              .
                            </p>
                          )}
                          {admin.summary?.decision.placed.map((p) => (
                            <p key={p.id}>
                              <strong>{p.place}.º</strong> · {label(p.id)}
                            </p>
                          ))}
                          <div className={styles.row}>
                            {view.round?.kind === "elimination" ? (
                              <>
                                <button
                                  disabled={
                                    busy || !admin.summary?.medianDecision
                                  }
                                  onClick={() =>
                                    void act("next-round", { mode: "median" })
                                  }
                                >
                                  Nueva ronda por mediana
                                </button>
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void act("next-round", {
                                      mode: view.isAnnual
                                        ? "top-one"
                                        : view.division === "Master"
                                          ? "top-three"
                                          : "top-five",
                                    })
                                  }
                                >
                                  {view.isAnnual
                                    ? "Seleccionar ganadora"
                                    : view.division === "Master"
                                      ? "Seleccionar tres finalistas"
                                      : "Seleccionar cinco finalistas"}
                                </button>
                              </>
                            ) : (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void act("next-round", { mode: "median" })
                                }
                              >
                                Confirmar resultado y continuar
                              </button>
                            )}
                          </div>
                        </section>
                      )}
                      {view.state === "active" &&
                        admin.completed.length === view.competitions.length &&
                        (!official ||
                          admin.snapshot.length === 0 ||
                          view.monthly?.winnerId) && (
                          <EventDialog
                            id="finish-event"
                            title="Finalizar juzgamiento"
                            triggerLabel="Finalizar juzgamiento"
                            busy={busy}
                          >
                            <p>
                              Se cerrará el acceso de los jueces y de la
                              proyección. Los resultados quedarán privados y
                              conservados.
                            </p>
                            <p>
                              {official
                                ? view.monthly?.winnerId
                                  ? "Se registrarán los puntos de participación, puestos y los cinco puntos de Foto del mes en la tabla privada."
                                  : "No hay fotografías participantes. Se finalizará sin Foto del mes ni puntos de liga."
                                : "Este encuentro es independiente y no sumará puntos de liga."}
                            </p>
                            <button
                              disabled={busy}
                              onClick={(e) => {
                                const d = e.currentTarget.closest("dialog");
                                void act("finish").then((saved) => {
                                  if (saved) d?.close();
                                });
                              }}
                            >
                              Confirmar finalización
                            </button>
                          </EventDialog>
                        )}
                    </div>
                    <div className={preparationStyles.right}>
                      <JudgingJudgePanel
                        view={view}
                        judges={judges}
                        busy={busy}
                        secret={secret}
                        act={act}
                        onHideCode={() => setSecret(null)}
                        notify={notify}
                        errorMessage={failed ? message : ""}
                      />
                      {view.state !== "finished" && (
                        <JudgingLiveProjection
                          eventId={eventId}
                          view={view}
                          projectionOpen={projectionOpen}
                          error={error}
                        />
                      )}
                    </div>
                  </div>
                )}
                {view.photo && (
                  <div
                    className={preparationStyles.bar}
                    aria-label="Control de la fotografía"
                  >
                    <p>
                      <b>{view.confirmed}/3 votos confirmados.</b>{" "}
                      {canAdvance
                        ? view.round?.state === "revealed"
                          ? "Puedes continuar con el juzgamiento."
                          : "Todo listo para mostrar el total al público."
                        : "Esperando los votos de los jueces."}
                    </p>
                    <button
                      disabled={!canAdvance || busy}
                      onClick={() => void act("advance")}
                    >
                      <JudgingIcon name="live" />{" "}
                      {busy
                        ? "Actualizando…"
                        : view.round?.state === "revealed"
                          ? view.round.index === view.round.count
                            ? "Terminar ronda"
                            : "Siguiente foto"
                          : "Avanzar · Mostrar punteos"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
function RoundTotals({ view }: { view: JudgingView }) {
  const r = view.admin?.history.find((r) => r.id === view.round?.id);
  return (
    <ul className={styles.list}>
      {r?.totals
        .slice()
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)
        .map((p) => (
          <li key={p.id}>
            {view.admin?.snapshot.find((s) => s.id === p.id)?.title}:{" "}
            <strong>{p.total} puntos</strong>
          </li>
        ))}
    </ul>
  );
}
