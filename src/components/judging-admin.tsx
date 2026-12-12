"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import { EventDialog } from "./event-dialog";
import {
  JudgingPhoto,
  JudgingIcon,
  useJudging,
  useJudgingWrite,
} from "./judging-shared";
import styles from "./judging.module.css";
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
    [secret, setSecret] = useState<{ label: string; value: string } | null>(
      null,
    );
  const busy = saving || Boolean(error && view);
  const [tab, setTab] = useState<Tab>("live");
  const projectionWindow = useRef<Window | null>(null);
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
          label:
            "Código individual. Cópialo ahora y compártelo únicamente con este juez.",
          value: result.code,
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
        setMessage("Proyección abierta.");
      }
      await refresh();
    } catch (e) {
      if (!popup.closed) popup.close();
      projectionWindow.current = null;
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
      className={`${styles.shell} ${styles.adminShell}`}
      aria-busy={busy}
    >
      <Link href={`/admin/eventos/${eventId}`}>Volver al evento</Link>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">Modo evento · {stateLabel}</p>
          <h1>{title}</h1>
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
              onClick={() => void openProjection()}
            >
              <JudgingIcon name="live" /> Abrir proyección
            </button>
          )}
        </div>
      </header>
      {message && (
        <p role={failed ? "alert" : "status"} className={styles.actionStatus}>
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!view && (
        <button disabled={busy} onClick={() => void act("prepare")}>
          Preparar juzgamiento
        </button>
      )}
      {secret && (
        <aside className={styles.notice}>
          <label>
            {secret.label}
            <input
              readOnly
              value={secret.value}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button className="secondary" onClick={() => setSecret(null)}>
            Ocultar código
          </button>
        </aside>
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
              <JudgingPlaces eventId={eventId} admin={admin} />
            )}
            {tab === "rounds" && (
              <JudgingHistory admin={admin} activeRoundId={view.round?.id} />
            )}
            {tab === "comments" && (
              <JudgingComments eventId={eventId} admin={admin} />
            )}
            {tab === "live" && (
              <>
                <details
                  className={styles.card}
                  open={view.state === "preparing"}
                >
                  <summary>
                    <strong>Panel de jueces</strong> · {admin.panel.length}/3
                  </summary>
                  <ul className={styles.list}>
                    {admin.panel.map((p) => (
                      <li key={p.id}>
                        <strong>{p.name}</strong> ·{" "}
                        {p.joined ? "Ingresó" : "Esperando ingreso"}
                        {view.photo &&
                          ` · ${p.voted ? "Voto confirmado" : "Voto pendiente"}`}
                        <div className={styles.row}>
                          {view.state !== "finished" && (
                            <EventDialog
                              id={`regenerate-${p.id}`}
                              title="Regenerar código"
                              triggerLabel="Nuevo código"
                              busy={busy}
                            >
                              <p>
                                Se cerrarán las sesiones de {p.name}. Sus votos
                                se conservarán.
                              </p>
                              <button
                                disabled={busy}
                                onClick={(e) => {
                                  const d = e.currentTarget.closest("dialog");
                                  void act("regenerate", {
                                    assignmentId: p.id,
                                  }).then(() => d?.close());
                                }}
                              >
                                Regenerar código
                              </button>
                            </EventDialog>
                          )}

                          {view.state === "preparing" && (
                            <button
                              className="secondary"
                              disabled={busy}
                              onClick={() =>
                                void act("remove", { assignmentId: p.id })
                              }
                            >
                              Quitar del evento
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {view.state === "preparing" && admin.panel.length < 3 && (
                    <form
                      className={styles.row}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void act("assign", {
                          judgeId: new FormData(e.currentTarget).get("judgeId"),
                        });
                      }}
                    >
                      <label>
                        Juez
                        <select name="judgeId" required>
                          <option value="">Selecciona un juez</option>
                          {judges
                            .filter(
                              (j) =>
                                !admin.panel.some((p) => p.judgeId === j.id),
                            )
                            .map((j) => (
                              <option value={j.id} key={j.id}>
                                {j.firstName} {j.lastName}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button disabled={busy}>Asignar y generar código</button>
                    </form>
                  )}
                </details>
                {view.state === "preparing" && (
                  <button
                    disabled={
                      busy ||
                      admin.panel.length !== 3 ||
                      admin.panel.some((p) => !p.joined)
                    }
                    onClick={() => void act("start")}
                  >
                    Iniciar evento
                  </button>
                )}
                {view.state === "active" &&
                  !view.monthly &&
                  (!view.division ||
                    admin.completed.includes(view.division)) && (
                    <section className={styles.card}>
                      <h2>Selecciona la división</h2>
                      <div className={styles.row}>
                        {["Master", "A", "B", "C"].map((d) => {
                          const count = admin.snapshot.filter(
                            (p) => p.division === d,
                          ).length;
                          return (
                            <EventDialog
                              key={d}
                              id={`division-${d}`}
                              title={`Iniciar división ${d}`}
                              triggerLabel={
                                admin.completed.includes(d)
                                  ? `${d} · Finalizada`
                                  : `${d} · ${count} fotos`
                              }
                              busy={busy || admin.completed.includes(d)}
                            >
                              <p>
                                {count === 1
                                  ? "Esta única fotografía obtendrá el primer puesto automáticamente."
                                  : count === 0
                                    ? "No hay fotos elegibles. La división finalizará sin ganador."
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
                                  }).then(() => dialog?.close());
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
                          {admin.completed.length < 4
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
                  <div className={styles.layout}>
                    <JudgingPhoto
                      key={`${view.round?.id}-${view.photo.id}`}
                      eventId={eventId}
                      photo={view.photo}
                      bubbles={view.bubbles}
                    />
                    <aside className={styles.card}>
                      <h2>División {view.division}</h2>
                      <p>
                        Ronda {view.round?.number} · {stage(view.round?.kind)}
                      </p>
                      <p>
                        Foto {view.round?.index} de {view.round?.count}
                      </p>
                      <ul className={styles.list}>
                        {admin.panel.map((p) => (
                          <li key={p.id}>
                            {p.voted ? "✓" : "○"} {p.name}
                            {p.score !== null ? ` · ${p.score} puntos` : ""}
                          </li>
                        ))}
                      </ul>
                      <button
                        disabled={!canAdvance || busy}
                        onClick={() => void act("advance")}
                      >
                        {busy
                          ? "Actualizando…"
                          : view.round?.state === "revealed"
                            ? view.round.index === view.round.count
                              ? "Terminar ronda"
                              : "Siguiente foto"
                            : "Avanzar · Mostrar punteos"}
                      </button>
                      <p className={styles.compact}>
                        {view.confirmed}/3 votos confirmados · Total:{" "}
                        {admin.currentTotal}
                      </p>
                    </aside>
                  </div>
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
                        Página {view.results.page + 1} de {view.results.pages}
                      </span>
                      <button
                        className="secondary"
                        disabled={
                          busy || view.results.page + 1 >= view.results.pages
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
                    <p>Revisa los resultados e inicia la siguiente etapa.</p>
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
                            disabled={busy || !admin.summary?.medianDecision}
                            onClick={() =>
                              void act("next-round", { mode: "median" })
                            }
                          >
                            Nueva ronda por mediana
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void act("next-round", { mode: "top-five" })
                            }
                          >
                            Seleccionar cinco finalistas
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
                  admin.completed.length === 4 &&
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
                        Se cerrará el acceso de los jueces y de la proyección.
                        Los resultados quedarán privados y conservados.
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
                          void act("finish").then(() => d?.close());
                        }}
                      >
                        Confirmar finalización
                      </button>
                    </EventDialog>
                  )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
function stage(value: string | undefined) {
  return value === "tie"
    ? "Desempate"
    : value === "placement"
      ? "Definición de puestos"
      : "Eliminación";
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
