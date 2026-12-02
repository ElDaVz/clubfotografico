"use client";

import { GalleryPhoto, type GalleryPhotoData } from "./gallery-photo";
import { useRef } from "react";
import { PhotoViewer, type PhotoViewerHandle } from "./photo-viewer";
import styles from "./gallery-collection.module.css";

export function GalleryCollection({
  photos,
  compact = false,
}: {
  photos: GalleryPhotoData[];
  compact?: boolean;
}) {
  const viewer = useRef<PhotoViewerHandle>(null);
  return (
    <div>
      <aside className={styles.notice}>
        <strong>Colección de demostración</strong>
        <p>
          Fotografías del club. Títulos, divisiones y ajustes de cámara
          simulados; créditos de autor pendientes.
        </p>
      </aside>
      {compact ? (
        <div className={styles.collection}>
          {photos.map((photo) => (
            <figure key={photo.id} className={styles.photo}>
              <GalleryPhoto photo={photo} />
            </figure>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.collection}>
            {photos.map((photo, index) => (
              <figure key={photo.id} className={styles.photo}>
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
          <PhotoViewer ref={viewer} />
        </>
      )}
    </div>
  );
}
