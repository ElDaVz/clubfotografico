"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { GalleryPhoto, type GalleryPhotoData } from "./gallery-photo";
import { PhotoViewer, type PhotoViewerHandle } from "./photo-viewer";
import { photoRows } from "../shared/photo-rows";
import styles from "./gallery-collection.module.css";

// Preferred sum of width/height ratios per row at each width of the cover.
const rowTargets = { phone: 1.9, tablet: 2.6, desktop: 3.4 };

/** Every width's placement travels as CSS variables, so nothing is measured. */
function coverPlacements(photos: GalleryPhotoData[]): CSSProperties[] {
  const ratios = photos.map((photo) => photo.width / photo.height);
  const styles: Record<string, number>[] = photos.map(() => ({}));
  for (const [size, target] of Object.entries(rowTargets))
    photoRows(ratios, target).forEach((placement, index) => {
      for (const [name, value] of Object.entries(placement))
        styles[index][`--${size}-${name}`] = Number(value.toFixed(6));
    });
  return styles;
}

const divisions = ["Todas", "Master", "A", "B", "C"] as const;

export function GalleryCollection({
  photos,
  compact = false,
}: {
  photos: GalleryPhotoData[];
  compact?: boolean;
}) {
  const viewer = useRef<PhotoViewerHandle>(null);
  const collectionId = useId();
  const [division, setDivision] = useState<(typeof divisions)[number]>("Todas");
  const placements = compact ? coverPlacements(photos) : [];
  const visible =
    division === "Todas"
      ? photos
      : photos.filter((photo) => photo.division === division);
  return (
    <div>
      {photos.some((photo) => !photo.author) && (
        <aside className={styles.notice}>
          <strong>Colección de demostración</strong>
          <p>
            Fotografías del club. Títulos, divisiones y ajustes de cámara
            simulados; créditos de autor pendientes.
          </p>
        </aside>
      )}
      {compact ? (
        <div className={styles.cover}>
          {photos.map((photo, index) => (
            <figure
              key={photo.id}
              className={styles.photo}
              style={placements[index]}
              data-photo-id={photo.id}
            >
              <button
                type="button"
                className={styles.thumbnail}
                aria-label={`Abrir ${photo.title}`}
                aria-haspopup="dialog"
                onClick={(event) =>
                  viewer.current?.open(photos, index, event.currentTarget)
                }
              >
                <GalleryPhoto photo={photo} />
              </button>
            </figure>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div
              className={styles.filters}
              role="group"
              aria-label="Filtrar por división"
            >
              <span>División</span>
              {divisions.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={division === option}
                  aria-controls={collectionId}
                  onClick={() => setDivision(option)}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className={styles.galleryActions}>
              <p className={styles.count} role="status" aria-live="polite">
                {visible.length}{" "}
                {visible.length === 1 ? "fotografía" : "fotografías"}
              </p>
              {visible.length > 0 && (
                <button
                  type="button"
                  className={styles.presentButton}
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    viewer.current?.open(visible, 0, event.currentTarget, true)
                  }
                >
                  Ver en presentación
                </button>
              )}
            </div>
          </div>
          <div id={collectionId}>
            {visible.length ? (
              <div className={styles.collection}>
                {visible.map((photo, index) => (
                  <figure
                    key={photo.id}
                    className={styles.photo}
                    data-photo-id={photo.id}
                  >
                    <button
                      type="button"
                      className={styles.thumbnail}
                      aria-label={`Abrir ${photo.title}`}
                      aria-haspopup="dialog"
                      onClick={(event) =>
                        viewer.current?.open(
                          visible,
                          index,
                          event.currentTarget,
                        )
                      }
                    >
                      <GalleryPhoto photo={photo} />
                    </button>
                  </figure>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>
                <h2>Aún no hay fotografías en esta división.</h2>
                <button type="button" onClick={() => setDivision("Todas")}>
                  Ver todas las fotografías
                </button>
              </div>
            )}
          </div>
        </>
      )}
      <PhotoViewer ref={viewer} />
    </div>
  );
}
