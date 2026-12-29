"use client";

import { useId, useRef, useState } from "react";
import { ActionIcon } from "./action-icon";
import { GalleryPhoto, type GalleryPhotoData } from "./gallery-photo";
import { PhotoViewer, type PhotoViewerHandle } from "./photo-viewer";
import styles from "./publication-review.module.css";

const divisions = ["Master", "A", "B", "C"] as const;

export function PublicationPhotos({
  photos,
  winnerId,
  title,
  publicationState,
}: {
  photos: GalleryPhotoData[];
  winnerId: string | null;
  title: string;
  publicationState: "current" | "previous" | "unpublished";
}) {
  const viewer = useRef<PhotoViewerHandle>(null);
  const collectionId = useId();
  const [division, setDivision] = useState("Todas");
  const winner = photos.find((photo) => photo.id === winnerId);
  const visible = photos.filter(
    (photo) => division === "Todas" || photo.division === division,
  );
  return (
    <div className={styles.content}>
      <div className={styles.overview}>
        <section
          className={`${styles.card} ${styles.winner}`}
          aria-label="Foto del mes"
        >
          {winner && (
            <button
              className={styles.winnerPhoto}
              type="button"
              aria-label={`Ver Foto del mes: ${winner.title}`}
              aria-haspopup="dialog"
              onClick={(event) =>
                viewer.current?.open([winner], 0, event.currentTarget)
              }
            >
              <GalleryPhoto photo={winner} />
            </button>
          )}
          <div className={styles.winnerCopy}>
            <span className={styles.badge}>
              <ActionIcon name="star" />
              Foto del mes
            </span>
            {winner ? (
              <>
                <h2>{winner.title}</h2>
                <p className={styles.muted}>{winner.author}</p>
              </>
            ) : (
              <p className={styles.muted}>Sin Foto del mes registrada.</p>
            )}
          </div>
        </section>
        <section
          className={`${styles.card} ${styles.summary}`}
          aria-label="Resumen de publicación"
        >
          <h2>{title}</h2>
          <p className={styles.muted}>{photos.length} fotografías</p>
          <div className={styles.destinations}>
            <span className={styles.destination}>
              <ActionIcon name="globe" />
              Inicio
            </span>
            <span className={styles.destination}>
              <ActionIcon name="camera" />
              Galería
            </span>
          </div>
          <p className={styles.muted}>
            {publicationState === "current"
              ? "Fotos y créditos publicados en ambos espacios."
              : publicationState === "previous"
                ? "Publicada anteriormente. Esta jornada ya no es la colección visible en inicio y galería."
                : "Al publicar, las fotografías y créditos aparecerán en inicio y galería."}
          </p>
        </section>
      </div>
      <section className={styles.section} aria-labelledby="publication-podiums">
        <h2 id="publication-podiums">Podios</h2>
        <div className={styles.podiums}>
          {divisions.map((item) => {
            const maxPlace = item === "Master" ? 3 : 5;
            const podium = photos
              .filter(
                (photo) =>
                  photo.division === item &&
                  photo.place != null &&
                  photo.place >= 1 &&
                  photo.place <= maxPlace,
              )
              .sort((a, b) => a.place! - b.place!);
            return (
              <section
                className={styles.card}
                key={item}
                aria-label={`Podio de División ${item}`}
              >
                <h3 className={styles.badge}>División {item}</h3>
                {podium.length ? (
                  <ol>
                    {podium.map((photo, index) => (
                      <li key={photo.id} value={photo.place!}>
                        <button
                          className={styles.podiumRow}
                          type="button"
                          aria-label={`Abrir ${photo.place}.º puesto de División ${item}: ${photo.title}`}
                          aria-haspopup="dialog"
                          onClick={(event) =>
                            viewer.current?.open(
                              podium,
                              index,
                              event.currentTarget,
                            )
                          }
                        >
                          <span
                            className={styles.rank}
                            data-place={photo.place}
                          >
                            {photo.place}
                          </span>
                          <span className={styles.podiumPhoto}>
                            <GalleryPhoto photo={photo} />
                          </span>
                          <span className={styles.podiumCopy}>
                            <strong>{photo.title}</strong>
                            <span className={styles.muted}>{photo.author}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={styles.empty}>Sin puestos registrados.</p>
                )}
              </section>
            );
          })}
        </div>
      </section>
      <section className={styles.section} aria-labelledby="publication-photos">
        <div className={styles.collectionHeader}>
          <h2 id="publication-photos">Fotografías y créditos</h2>
          <div
            className={styles.filters}
            role="group"
            aria-label="Filtrar fotografías por división"
          >
            {["Todas", ...divisions].map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === division}
                aria-controls={collectionId}
                onClick={() => setDivision(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <p className={styles.muted} role="status" aria-live="polite">
          {visible.length} {visible.length === 1 ? "fotografía" : "fotografías"}
        </p>
        <div id={collectionId}>
          {visible.length ? (
            <div className={styles.gallery}>
              {visible.map((photo, index) => (
                <button
                  className={styles.galleryCard}
                  type="button"
                  key={photo.id}
                  aria-label={`Abrir ${photo.title}`}
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    viewer.current?.open(visible, index, event.currentTarget)
                  }
                >
                  <GalleryPhoto photo={photo} />
                  <span className={styles.credit}>
                    <strong>{photo.title}</strong>
                    <span>
                      © {photo.author} · División {photo.division}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className={styles.empty}>No hay fotografías en esta división.</p>
          )}
        </div>
      </section>
      <PhotoViewer ref={viewer} />
    </div>
  );
}
