"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { capacities, type Division } from "../modules/membership/capacity";
import {
  direction,
  reviewAssignments,
  seasonDivisions,
  type SeasonProposal,
  type SeasonRow,
} from "../modules/seasons/rules";
import { post } from "./api";
import { ActionIcon } from "./action-icon";
import { EventDialog } from "./event-dialog";
import styles from "./season-close.module.css";

type Change = Pick<SeasonRow, "memberId" | "name" | "from"> & { to: Division };

export function SeasonChanges({ rows }: { rows: Change[] }) {
  return (
    <div className={styles.changes}>
      {(
        [
          ["up", "Ascensos"],
          ["down", "Descensos"],
        ] as const
      ).map(([kind, title]) => {
        const moves = rows.filter(
          (row) => direction(row.from, row.to) === kind,
        );
        return (
          <section key={kind} aria-label={title}>
            <h3>
              {title} ({moves.length})
            </h3>
            {moves.length ? (
              <ul>
                {moves.map((row) => (
                  <li key={row.memberId} data-direction={kind}>
                    <strong>{row.name}</strong>
                    <span>
                      <del>{row.from}</del> → <ins>{row.to}</ins>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Sin cambios.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function SeasonClose({
  year,
  proposal,
  token,
}: {
  year: number;
  proposal: SeasonProposal;
  token: string;
}) {
  const router = useRouter();
  const [assignments, setAssignments] = useState<
    Record<string, Division | undefined>
  >(() =>
    Object.fromEntries(
      proposal.rows.map((row) => [row.memberId, row.proposed ?? undefined]),
    ),
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { pending, counts, exceeded, adjusted } = reviewAssignments(
    proposal,
    assignments,
  );
  const names = new Map(proposal.rows.map((row) => [row.memberId, row.name]));
  const blocked = pending.length > 0 || exceeded.length > 0;

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await post(`/api/admin/temporadas/${year}/cierre`, {
        token,
        assignments,
        reason,
        confirmed: true,
      });
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No fue posible cerrar la temporada.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {proposal.ties.length > 0 && (
        <section className={styles.notice} aria-label="Empates por resolver">
          <h2>Empates por resolver</h2>
          <ul>
            {proposal.ties.map((tie) => (
              <li key={`${tie.from}-${tie.to}`}>
                {tie.slots === 1
                  ? "Un socio pasa"
                  : `${tie.slots} socios pasan`}{" "}
                de {tie.from} a {tie.to}. Elige entre{" "}
                {tie.memberIds.map((id) => names.get(id)).join(", ")}.
              </li>
            ))}
          </ul>
        </section>
      )}
      {seasonDivisions.map((division) => {
        const rows = proposal.rows.filter((row) => row.from === division);
        const limit =
          division === "C"
            ? null
            : capacities[division as "Master" | "A" | "B"];
        return (
          <section
            key={division}
            className={styles.card}
            aria-label={`División ${division}`}
          >
            <div className={styles.toolbar}>
              <h2>División {division}</h2>
              <span
                data-exceeded={exceeded.some((item) => item === division)}
                className={styles.badge}
              >
                Próxima temporada: {counts[division]}
                {limit === null ? "" : ` de ${limit}`}
              </span>
            </div>
            {rows.length ? (
              <div className={styles.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Puesto</th>
                      <th scope="col">Socio</th>
                      <th scope="col">Puntos</th>
                      <th scope="col">Próxima división</th>
                      <th scope="col">Cambio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const next = assignments[row.memberId];
                      const change = next && direction(row.from, next);
                      return (
                        <tr key={row.memberId}>
                          <td>{row.rank}</td>
                          <th scope="row">{row.name}</th>
                          <td>{row.total}</td>
                          <td>
                            <select
                              aria-label={`Próxima división de ${row.name}`}
                              value={next ?? ""}
                              disabled={busy}
                              onChange={(event) =>
                                setAssignments((current) => ({
                                  ...current,
                                  [row.memberId]:
                                    (event.target.value as Division) ||
                                    undefined,
                                }))
                              }
                            >
                              {row.proposed === null && (
                                <option value="">Elegir</option>
                              )}
                              {seasonDivisions.map((option) => (
                                <option key={option}>{option}</option>
                              ))}
                            </select>
                          </td>
                          <td data-direction={change ?? "pending"}>
                            {change === "up"
                              ? "↑ Asciende"
                              : change === "down"
                                ? "↓ Desciende"
                                : change === "same"
                                  ? "Permanece"
                                  : "Empate por resolver"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">Sin socios activos.</p>
            )}
          </section>
        );
      })}
      <section className={styles.card} aria-label="Confirmar cierre">
        {pending.length > 0 && (
          <p role="status">
            Falta elegir la división de{" "}
            {pending.map((row) => row.name).join(", ")}.
          </p>
        )}
        {exceeded.length > 0 && (
          <p role="alert">
            Supera el cupo de socios activos: {exceeded.join(", ")}.
          </p>
        )}
        <EventDialog
          id="confirmar-cierre"
          title={`Cerrar temporada ${year}`}
          triggerLabel="Revisar y cerrar temporada"
          triggerIcon={<ActionIcon name="check" />}
          triggerClassName={styles.primary}
          busy={busy}
        >
          {blocked ? (
            <p>Resuelve los pendientes antes de cerrar la temporada.</p>
          ) : (
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                void confirm();
              }}
            >
              <SeasonChanges
                rows={proposal.rows.map((row) => ({
                  ...row,
                  to: assignments[row.memberId]!,
                }))}
              />
              <p>
                Se actualizará la división actual de estos socios. Los puntos y
                resultados de {year} no cambian. El cierre es definitivo.
              </p>
              {adjusted && (
                <label>
                  Motivo de los ajustes
                  <textarea
                    required
                    maxLength={500}
                    value={reason}
                    disabled={busy}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <button type="submit" disabled={busy}>
                {busy ? "Cerrando…" : "Confirmar cierre"}
              </button>
            </form>
          )}
        </EventDialog>
      </section>
    </>
  );
}
