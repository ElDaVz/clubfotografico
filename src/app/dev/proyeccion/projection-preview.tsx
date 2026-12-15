"use client";

import Image from "next/image";
import { useState } from "react";
import {
  JudgingProjectionStage,
  type ProjectionView,
} from "../../../components/judging-projection-stage";
import { annualGallery } from "../../../shared/annual-gallery";
import judgingStyles from "../../../components/judging.module.css";
import styles from "./projection-preview.module.css";
import { ProjectionPhotoFrame } from "../../../components/judging-projection-scene";

const scenarios = [
  ["waiting", "Espera"],
  ["voting", "Votación"],
  ["revealed", "Total revelado"],
  ["results", "Resultados"],
  ["offline", "Desconexión"],
  ["unavailable", "Acceso no disponible"],
] as const;
type Scenario = (typeof scenarios)[number][0];
const archive = annualGallery();
const examples = [...archive.color, ...archive["blanco-y-negro"]].slice(0, 12);
const scores = [15, 14, 14, 12, 11, 10, 10, 9, 8, 7, 6, 3];

export function ProjectionPreview() {
  const [scenario, setScenario] = useState<Scenario>("revealed");
  const [count, setCount] = useState(12);
  const [page, setPage] = useState(0);
  const [round, setRound] = useState(1);
  const [decided, setDecided] = useState(false);
  const [orientation, setOrientation] = useState("vertical");
  const currentPhoto = orientation === "vertical" ? examples[2] : examples[0];
  const collection = Array.from({ length: count }, (_, index) => ({
    ...examples[index % examples.length],
    id: `preview-${index}`,
    total: Math.max(
      3,
      (count === 40
        ? index === 0
          ? 15
          : index <= 12
            ? 12
            : index <= 24
              ? 9
              : 6
        : scores[index]) -
        (round - 1),
    ),
  }));
  const pageSize = 6;
  const pages = Math.ceil(count / pageSize);
  const currentPage = Math.min(page, pages - 1);
  const view: ProjectionView = {
    division: "A",
    theme: "Luz y paisaje",
    round: {
      id: `preview-round-${round}`,
      number: round,
      kind: scenario === "results" && count <= 4 ? "placement" : "elimination",
      state:
        scenario === "results"
          ? decided
            ? "decided"
            : "closed"
          : scenario === "voting"
            ? "open"
            : "revealed",
      index: 2,
      count: 12,
    },
    photo:
      scenario === "results" || scenario === "waiting"
        ? null
        : { id: currentPhoto.id },
    confirmed: scenario === "voting" ? 2 : 3,
    revealedTotal:
      scenario === "revealed" || scenario === "offline"
        ? round === 1
          ? 12
          : 9
        : null,
    progress: scenario === "results" ? 100 : scenario === "waiting" ? 0 : 25,
    results:
      scenario === "results"
        ? {
            page: currentPage,
            pages,
            count,
            decided,
            photos: collection
              .slice(currentPage * pageSize, (currentPage + 1) * pageSize)
              .map((photo, index) => ({
                id: photo.id,
                total: photo.total,
                roundPosition:
                  collection.filter((other) => other.total > photo.total)
                    .length + 1,
                tied:
                  collection.filter((other) => other.total === photo.total)
                    .length > 1,
                place: !decided
                  ? null
                  : count === 1
                    ? 1
                    : count === 4 && currentPage * pageSize + index === 3
                      ? 4
                      : null,
                advances:
                  !decided || count === 1
                    ? null
                    : count === 40
                      ? photo.total >= 9 - (round - 1)
                      : currentPage * pageSize + index < (count === 12 ? 7 : 3),
              })),
          }
        : null,
  };
  return (
    <div className={styles.preview}>
      <header className={styles.controls}>
        <strong>Vista previa local</strong>
        <nav aria-label="Escenarios de proyección">
          {scenarios.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === scenario}
              onClick={() => setScenario(value)}
            >
              {label}
            </button>
          ))}
        </nav>
        <label>
          Fotografías
          <select
            value={count}
            onChange={(event) => {
              setCount(Number(event.target.value));
              setPage(0);
            }}
            disabled={scenario !== "results"}
          >
            {[1, 4, 6, 12, 40].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Página
          <select
            value={currentPage}
            onChange={(event) => setPage(Number(event.target.value))}
            disabled={scenario !== "results" || pages === 1}
          >
            {Array.from({ length: pages }, (_, index) => (
              <option key={index} value={index}>
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ronda
          <select
            value={round}
            onChange={(event) => setRound(Number(event.target.value))}
          >
            <option>1</option>
            <option>2</option>
          </select>
        </label>
        <label>
          Formato
          <select
            value={orientation}
            onChange={(event) => setOrientation(event.target.value)}
          >
            <option value="vertical">Vertical</option>
            <option value="horizontal">Horizontal</option>
          </select>
        </label>
        <label className={styles.decision}>
          <input
            type="checkbox"
            checked={decided}
            disabled={scenario !== "results"}
            onChange={(event) => setDecided(event.target.checked)}
          />
          Decisión confirmada
        </label>
        <span className={styles.note}>
          Punteos de ejemplo · sin modificar eventos
        </span>
      </header>
      <div className={styles.canvas}>
        <JudgingProjectionStage
          view={scenario === "waiting" ? null : view}
          error={
            scenario === "offline" || scenario === "unavailable"
              ? "Sin conexión"
              : ""
          }
          errorStatus={scenario === "unavailable" ? 403 : null}
          renderPhoto={(photo, thumbnail) => {
            const image = [...examples, ...collection].find(
              (item) => item.id === photo.id,
            )!;
            const content = (
              <section
                className={
                  thumbnail ? judgingStyles.thumbnail : judgingStyles.photoBlock
                }
              >
                <div className={judgingStyles.photo}>
                  <Image
                    src={image.src}
                    width={image.width}
                    height={image.height}
                    alt="Fotografía anónima"
                    unoptimized
                    loading={thumbnail ? "lazy" : "eager"}
                  />
                </div>
              </section>
            );
            return (
              <ProjectionPhotoFrame
                src={image.src}
                variant={thumbnail ? "result" : "photo"}
              >
                {content}
              </ProjectionPhotoFrame>
            );
          }}
        />
      </div>
    </div>
  );
}
