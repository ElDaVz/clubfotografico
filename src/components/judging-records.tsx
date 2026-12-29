"use client";
import { useState } from "react";
import type { JudgingView } from "../modules/judging/service";
import { roundOutcome } from "../modules/judging/presentation";
import {
  competitionLabel,
  isAnnualCompetition,
} from "../modules/awards/annual";
import { EventDialog } from "./event-dialog";
import { JudgingPhoto } from "./judging-shared";
import styles from "./judging.module.css";

type Admin = NonNullable<JudgingView["admin"]>;
function DivisionFilter({
  competitions,
  value,
  onChange,
}: {
  competitions: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      División
      <select
        aria-label="División"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Todas</option>
        {competitions.map((d) => (
          <option key={d} value={d}>
            {isAnnualCompetition(d) ? competitionLabel(d) : d}
          </option>
        ))}
      </select>
    </label>
  );
}
function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  return pages > 1 ? (
    <nav className={styles.row} aria-label="Paginación">
      <button
        className="secondary"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        Anterior
      </button>
      <span>
        Página {page + 1} de {pages}
      </span>
      <button
        className="secondary"
        disabled={page + 1 >= pages}
        onClick={() => onChange(page + 1)}
      >
        Siguiente
      </button>
    </nav>
  ) : null;
}
export function JudgingPlaces({
  eventId,
  admin,
  competitions,
}: {
  eventId: string;
  admin: Admin;
  competitions: string[];
}) {
  const [division, setDivision] = useState("");
  const [page, setPage] = useState(0);
  const places = admin.placements
    .filter((p) => !division || p.division === division)
    .sort((a, b) => a.division.localeCompare(b.division) || a.place - b.place);
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(places.length / 20) - 1),
  );
  return (
    <section className={styles.records}>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">Resultados privados</p>
          <h2>Puestos confirmados</h2>
        </div>
        <DivisionFilter
          competitions={competitions}
          value={division}
          onChange={(value) => {
            setDivision(value);
            setPage(0);
          }}
        />
      </header>
      {places.length ? (
        <div className={styles.placesGrid}>
          {places.slice(currentPage * 20, (currentPage + 1) * 20).map((p) => {
            const photo = admin.snapshot.find((s) => s.id === p.id)!;
            return (
              <article className={styles.placeCard} key={p.id}>
                <JudgingPhoto
                  eventId={eventId}
                  photo={photo}
                  thumbnail
                  zoomControls={false}
                />
                <div>
                  <span className={styles.badge}>
                    {p.place}.º puesto · {p.division}
                  </span>
                  <h3>{photo.title}</h3>
                  <p className={styles.compact}>{photo.code}</p>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className={styles.notice}>
          Aún no hay puestos confirmados para esta selección.
        </p>
      )}
      <Pagination
        page={currentPage}
        pages={Math.ceil(places.length / 20)}
        onChange={setPage}
      />
    </section>
  );
}
export function JudgingHistory({
  admin,
  activeRoundId,
  competitions,
}: {
  admin: Admin;
  competitions: string[];
  activeRoundId?: string;
}) {
  const [division, setDivision] = useState("");
  const [roundId, setRoundId] = useState("");
  const [page, setPage] = useState(0);
  const rounds = admin.history.filter(
    (r) => !division || r.division === division,
  );
  const round =
    rounds.find((r) => r.id === roundId) ??
    rounds.find((r) => r.id === activeRoundId) ??
    rounds.at(-1);
  const entries = round ? [...round.entries] : [];
  const total = (id: string) => round?.totals.find((t) => t.id === id)?.total;
  entries.sort(
    (a, b) => (total(b) ?? -1) - (total(a) ?? -1) || a.localeCompare(b),
  );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(entries.length / 20) - 1),
  );
  return (
    <section className={styles.records}>
      <header>
        <p className="eyebrow">Trazabilidad</p>
        <h2>Historial de rondas</h2>
      </header>
      <div className={styles.filters}>
        <DivisionFilter
          competitions={competitions}
          value={division}
          onChange={(v) => {
            setDivision(v);
            setRoundId("");
            setPage(0);
          }}
        />
        <label>
          Ronda
          <select
            aria-label="Ronda"
            value={round?.id ?? ""}
            onChange={(e) => {
              setRoundId(e.target.value);
              setPage(0);
            }}
          >
            {rounds.map((r) => (
              <option value={r.id} key={r.id}>
                {r.division} · Ronda {r.number}
                {r.kind === "tie" ? " · Desempate" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      {round ? (
        <>
          <p className={styles.badge}>
            {round.state === "decided"
              ? "Resultado confirmado"
              : round.state === "closed"
                ? "Pendiente de siguiente etapa"
                : "En curso"}
          </p>
          <div className={styles.tableScroll}>
            <table>
              <caption>Votos y totales de la ronda seleccionada</caption>
              <thead>
                <tr>
                  <th>Fotografía</th>
                  {admin.panel.map((j) => (
                    <th key={j.id}>{j.name}</th>
                  ))}
                  <th>Total</th>
                  <th>Decisión</th>
                </tr>
              </thead>
              <tbody>
                {entries
                  .slice(currentPage * 20, (currentPage + 1) * 20)
                  .map((id) => {
                    const photo = admin.snapshot.find((p) => p.id === id)!;
                    return (
                      <tr key={id}>
                        <th scope="row">
                          {photo.title}
                          <small>{photo.code}</small>
                        </th>
                        {admin.panel.map((j) => (
                          <td key={j.id}>
                            {round.votes.find(
                              (v) =>
                                v.entryId === id && v.assignmentId === j.id,
                            )?.score ?? "—"}
                          </td>
                        ))}
                        <td>{total(id) ?? "Pendiente"}</td>
                        <td>{roundOutcome(id, round.decision)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={currentPage}
            pages={Math.ceil(entries.length / 20)}
            onChange={setPage}
          />
        </>
      ) : (
        <p className={styles.notice}>
          Las rondas aparecerán cuando comience el juzgamiento.
        </p>
      )}
    </section>
  );
}
export function JudgingComments({
  eventId,
  admin,
  competitions,
}: {
  eventId: string;
  admin: Admin;
  competitions: string[];
}) {
  const [division, setDivision] = useState("");
  const [judge, setJudge] = useState("");
  const [photo, setPhoto] = useState("");
  const [page, setPage] = useState(0);
  const comments = admin.comments.filter(
    (c) =>
      (!division ||
        admin.snapshot.find((p) => p.id === c.entryId)?.division ===
          division) &&
      (!judge || c.assignmentId === judge) &&
      (!photo || c.entryId === photo),
  );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(comments.length / 20) - 1),
  );
  return (
    <section className={styles.records}>
      <header>
        <p className="eyebrow">Solo administración</p>
        <h2>Comentarios privados</h2>
      </header>
      <div className={styles.filters}>
        <DivisionFilter
          competitions={competitions}
          value={division}
          onChange={(v) => {
            setDivision(v);
            setPhoto("");
            setPage(0);
          }}
        />
        <label>
          Juez del comentario
          <select
            aria-label="Juez del comentario"
            value={judge}
            onChange={(e) => {
              setJudge(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todos</option>
            {admin.panel.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fotografía del comentario
          <select
            aria-label="Fotografía del comentario"
            value={photo}
            onChange={(e) => {
              setPhoto(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todas</option>
            {admin.snapshot
              .filter((p) => !division || p.division === division)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · {p.code}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className={styles.commentList}>
        {comments.slice(currentPage * 20, (currentPage + 1) * 20).map((c) => {
          const p = admin.snapshot.find((p) => p.id === c.entryId)!;
          const round = admin.history.find((r) => r.id === c.roundId);
          return (
            <article
              className={styles.commentCard}
              key={`${c.roundId}-${c.entryId}-${c.assignmentId}`}
            >
              <div>
                <h3>{p.title}</h3>
                <p className={styles.compact}>
                  {p.code} ·{" "}
                  {admin.panel.find((j) => j.id === c.assignmentId)?.name} ·
                  Ronda {round?.number}
                </p>
                <p className={styles.excerpt}>{c.comment}</p>
              </div>
              <EventDialog
                id={`comment-${c.roundId}-${c.entryId}-${c.assignmentId}`}
                title="Detalle del comentario"
                triggerLabel="Ver comentario"
              >
                <JudgingPhoto
                  eventId={eventId}
                  photo={p}
                  thumbnail
                  zoomControls={false}
                />
                <h3>{p.title}</h3>
                <p>
                  {p.code} ·{" "}
                  {admin.panel.find((j) => j.id === c.assignmentId)?.name} ·{" "}
                  {c.score}/5
                </p>
                <blockquote>{c.comment}</blockquote>
              </EventDialog>
            </article>
          );
        })}
      </div>
      {!comments.length && (
        <p className={styles.notice}>No hay comentarios para esta selección.</p>
      )}
      <Pagination
        page={currentPage}
        pages={Math.ceil(comments.length / 20)}
        onChange={setPage}
      />
      <p className={styles.compact}>
        Los comentarios permanecen privados hasta que exista publicación de
        resultados.
      </p>
    </section>
  );
}
