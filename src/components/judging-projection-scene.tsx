"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { ProjectionView } from "./judging-projection-stage";
import styles from "./judging-projection-scene.module.css";

// Both layers reuse the same authorized blob; the background never fetches a
// second private image or exposes a capability in a CSS URL.
export function ProjectionPhotoFrame({
  src,
  children,
  variant = "photo",
}: {
  src?: string;
  children: ReactNode;
  variant?: "photo" | "result";
}) {
  return (
    <div className={styles.photoSurface} data-variant={variant}>
      <div
        className={styles.background}
        style={src ? { backgroundImage: `url("${src}")` } : undefined}
        aria-hidden="true"
      />
      <div className={styles.frame}>{children}</div>
    </div>
  );
}

function Aperture() {
  return (
    <svg
      className={styles.aperture}
      viewBox="0 0 200 200"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="100"
        cy="100"
        r="90"
        stroke="currentColor"
        strokeWidth="9"
        strokeDasharray="1.1 6.9"
      />
      <circle cx="100" cy="100" r="74" stroke="currentColor" opacity=".6" />
      <circle
        cx="100"
        cy="100"
        r="58"
        stroke="currentColor"
        strokeWidth="4"
        strokeDasharray="1 11"
        opacity=".5"
      />
      <path
        d="M124 110 110 124 90 124 76 110 76 90 90 76 110 76 124 90Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function RoundTotal({ total, round }: { total: number; round?: number }) {
  const number = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = number.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const start = performance.now();
    const finish = () => {
      cancelAnimationFrame(frame);
      element.textContent = String(total);
    };
    const animate = (now: number) => {
      const progress = Math.min(1, (now - start) / 1300);
      element.textContent = String(Math.round(total * progress));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    const onMotionChange = () => {
      if (motion.matches) finish();
    };
    if (motion.matches) finish();
    else {
      element.textContent = "0";
      frame = requestAnimationFrame(animate);
    }
    motion.addEventListener("change", onMotionChange);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", onMotionChange);
    };
  }, [total]);
  return (
    <div className={styles.total}>
      <p className={styles.eyebrow}>Total · Ronda {round}</p>
      <div className={styles.dial}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {Array.from({ length: 15 }, (_, index) => {
            const angle = (index / 15) * 2 * Math.PI - Math.PI / 2;
            return (
              <line
                key={index}
                data-on={index < total}
                style={{ "--tick": index } as CSSProperties}
                x1={100 + 84 * Math.cos(angle)}
                y1={100 + 84 * Math.sin(angle)}
                x2={100 + 96 * Math.cos(angle)}
                y2={100 + 96 * Math.sin(angle)}
              />
            );
          })}
        </svg>
        <p className={styles.score} aria-label="Total de la fotografía">
          <b ref={number}>{total}</b>
          <small> de 15 puntos</small>
        </p>
      </div>
    </div>
  );
}

function ProjectionResults({
  view,
  renderPhoto,
}: {
  view: ProjectionView;
  renderPhoto: (
    photo: NonNullable<ProjectionView["photo"]>,
    thumbnail: boolean,
  ) => ReactNode;
}) {
  const results = view.results!;
  const columns =
    results.photos.length === 1 ? 1 : results.photos.length <= 4 ? 2 : 4;
  const hasAdvancement =
    results.decided && results.photos.some((photo) => photo.advances === true);
  const hasPlacement =
    results.decided && results.photos.some((photo) => photo.place !== null);
  return (
    <section
      className={`${styles.scene} ${styles.results}`}
      aria-label="Resultados de la ronda"
    >
      <header className={styles.resultsHeader}>
        <div>
          <p className={styles.eyebrow}>Ronda {view.round?.number} terminada</p>
          <h1>Resultados</h1>
          <p className={styles.resultStatus} role="status">
            {!results.decided && <i aria-hidden="true" />}
            {results.decided
              ? "Resultado confirmado"
              : "Pendiente de confirmación"}
          </p>
        </div>
        <div className={styles.legend}>
          {hasAdvancement && (
            <span>
              <i aria-hidden="true" />
              Clasifica a la siguiente ronda
            </span>
          )}
          {hasPlacement && (
            <span>
              <i aria-hidden="true" />
              Puesto confirmado
            </span>
          )}
        </div>
      </header>
      <div
        className={styles.resultGrid}
        style={
          {
            "--columns": columns,
            "--rows": Math.ceil(results.photos.length / columns),
          } as CSSProperties
        }
      >
        {results.photos.map((photo, index) => {
          const emphasized =
            results.decided &&
            (photo.advances === true || photo.place !== null);
          return (
            <figure
              key={photo.id}
              className={styles.tile}
              data-emphasis={emphasized}
              data-muted={results.decided && !emphasized}
              style={{ "--entry": index } as CSSProperties}
            >
              {renderPhoto({ id: photo.id }, true)}
              <span
                className={styles.position}
                aria-label={`Posición de ronda: ${photo.roundPosition}`}
              >
                {photo.roundPosition}.º en ronda
              </span>
              <figcaption>
                <strong
                  className={styles.resultTotal}
                  aria-label="Total de la ronda"
                >
                  {photo.total}
                  <small> / 15</small>
                </strong>
                <div className={styles.tags}>
                  {photo.tied && <span>Empate</span>}
                  {results.decided && photo.place !== null && (
                    <span data-confirmed="true">{photo.place}.º puesto</span>
                  )}
                  {results.decided && photo.advances === true && (
                    <span data-confirmed="true">Clasificada</span>
                  )}
                </div>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <p className={styles.pagination}>
        Página {results.page + 1} de {results.pages} · {results.count}{" "}
        fotografías
      </p>
    </section>
  );
}

function ProjectionConnection({ status }: { status: number | null }) {
  const unavailable = status !== null && [401, 403, 404].includes(status);
  return (
    <div className={`${styles.scene} ${styles.connection}`}>
      <div role="alert">
        <svg
          className={styles.connectionIcon}
          viewBox="0 0 200 200"
          fill="none"
          aria-hidden="true"
          data-unavailable={unavailable}
        >
          <circle
            cx="100"
            cy="100"
            r="90"
            stroke="currentColor"
            strokeWidth="9"
            strokeDasharray="1.1 6.9"
          />
          <polygon
            points="127.7,111.5 111.5,127.7 88.5,127.7 72.3,111.5 72.3,88.5 88.5,72.3 111.5,72.3 127.7,88.5"
            stroke="var(--projection-accent)"
            strokeWidth="2"
          />
        </svg>
        <h1>{unavailable ? "Proyección no disponible" : "Reconectando…"}</h1>
        <p>
          {unavailable
            ? status === 404
              ? "Este evento no está disponible."
              : "Abre de nuevo la proyección desde administración."
            : "Un momento, por favor"}
        </p>
      </div>
    </div>
  );
}

export function JudgingProjectionScene({
  view,
  renderPhoto,
  error = "",
  errorStatus = null,
  embedded = false,
}: {
  view: ProjectionView | null;
  error?: string;
  errorStatus?: number | null;
  embedded?: boolean;
  renderPhoto: (
    photo: NonNullable<ProjectionView["photo"]>,
    thumbnail: boolean,
  ) => ReactNode;
}) {
  const revealed = view?.photo && view.revealedTotal !== null;
  const Container = embedded ? "div" : "main";
  const WaitingHeading = embedded ? "h3" : "h1";
  return (
    <Container
      className={styles.screen}
      id={embedded ? undefined : "contenido"}
    >
      <div className={styles.canvas}>
        {error ? (
          <ProjectionConnection status={errorStatus} />
        ) : view?.results ? (
          <ProjectionResults
            key={`${view.round?.id}-${view.results.page}`}
            view={view}
            renderPhoto={renderPhoto}
          />
        ) : view?.photo ? (
          <div className={styles.scene} data-revealed={Boolean(revealed)}>
            <div key={`photo-${view.round?.id}-${view.photo.id}`}>
              {renderPhoto(view.photo, false)}
            </div>
            <p className={styles.pill}>
              <i aria-hidden="true" />
              División {view.division} · Ronda {view.round?.number}
            </p>
            <p
              className={styles.counter}
              aria-label={`Fotografía ${view.round?.index} de ${view.round?.count}`}
            >
              {String(view.round?.index ?? 1).padStart(2, "0")}
              <small> / {view.round?.count}</small>
            </p>
            {revealed && (
              <RoundTotal
                key={`total-${view.round?.id}-${view.photo.id}`}
                total={view.revealedTotal!}
                round={view.round?.number}
              />
            )}
            <div className={styles.bottom}>
              <div
                className={styles.segments}
                role="progressbar"
                aria-label="Progreso de ronda"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={view.progress}
              >
                {Array.from({ length: view.round?.count ?? 0 }, (_, index) => (
                  <i
                    key={index}
                    data-state={
                      index < (view.round?.index ?? 1) - 1
                        ? "done"
                        : index === (view.round?.index ?? 1) - 1
                          ? "current"
                          : "pending"
                    }
                  />
                ))}
              </div>
              {!revealed && (
                <div
                  className={styles.votes}
                  aria-label={`${view.confirmed} de 3 votos confirmados`}
                >
                  <span>Votos</span>
                  {[0, 1, 2].map((index) => (
                    <svg
                      key={index}
                      viewBox="0 0 32 32"
                      aria-hidden="true"
                      data-on={index < view.confirmed}
                    >
                      <polygon points="10,2 22,2 30,10 30,22 22,30 10,30 2,22 2,10" />
                      <path d="m9 16 5 5 10-11" />
                    </svg>
                  ))}
                  <b>{view.confirmed}/3</b>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className={`${styles.scene} ${styles.waiting}`}>
            <div className={styles.brand}>
              <Image
                src="/brand/club-logo.svg"
                width={805}
                height={357}
                alt="Club Fotográfico Quetzaltenango"
                unoptimized
              />
            </div>
            <Aperture />
            <div className={styles.waitingCopy}>
              <p className={styles.eyebrow}>
                {view?.division ? `División ${view.division}` : "Preparación"}
                {view?.round ? ` · Ronda ${view.round.number}` : ""}
              </p>
              <WaitingHeading className={styles.waitingTitle}>
                Una mirada.
                <br />
                Muchas historias.
              </WaitingHeading>
              <p>Preparando la siguiente ronda</p>
              <span className={styles.dots} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
      </div>
    </Container>
  );
}
