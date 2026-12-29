"use client";

import { useRef, type CSSProperties } from "react";
import {
  GalleryPhoto,
  type GalleryPhotoData,
} from "../../../components/gallery-photo";
import {
  PhotoViewer,
  type PhotoViewerHandle,
} from "../../../components/photo-viewer";
import styles from "./home.module.css";

export function DivisionCards({
  photos = [],
}: {
  photos?: GalleryPhotoData[];
}) {
  const viewer = useRef<PhotoViewerHandle>(null);

  return (
    <>
      <div
        className={styles.divisions}
        role="group"
        aria-label="Ganadores por división"
      >
        {(["Master", "A", "B", "C"] as const).map((division) => {
          const divisionPhotos = photos.filter(
            (photo) => photo.division === division,
          );
          const demo =
            divisionPhotos.length > 0 &&
            divisionPhotos.every((photo) => photo.demonstration);
          const maxPlace = division === "Master" ? 3 : 5;
          const podium = demo
            ? divisionPhotos
                .slice(0, maxPlace)
                .map((photo, index) => ({ ...photo, place: index + 1 }))
            : divisionPhotos
                .filter(
                  (photo) =>
                    photo.place != null &&
                    photo.place >= 1 &&
                    photo.place <= maxPlace,
                )
                .sort((left, right) => left.place! - right.place!);
          const first = podium.find((photo) => photo.place === 1);
          return (
            <article
              className={styles.division}
              key={division}
              aria-label={`División ${division}`}
            >
              <h4 className={styles.divisionLabel}>División {division}</h4>
              {first ? (
                <button
                  type="button"
                  className={styles.winnerButton}
                  aria-label={`Ver podio de División ${division}`}
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    viewer.current?.openPodium(podium, event.currentTarget)
                  }
                >
                  <span
                    className={styles.fan}
                    aria-hidden="true"
                    style={
                      {
                        "--fan-card-width": podium.length > 3 ? "26%" : "34%",
                      } as CSSProperties
                    }
                  >
                    {podium.map((photo, index) => (
                      <span
                        key={photo.id}
                        className={styles.fanCard}
                        style={
                          {
                            "--angle": `${(index - (podium.length - 1) / 2) * 6}deg`,
                            "--lift": `${Math.abs(index - (podium.length - 1) / 2) * 5}px`,
                          } as CSSProperties
                        }
                      >
                        <GalleryPhoto photo={photo} />
                      </span>
                    ))}
                  </span>
                  <span className={styles.winnerDetails}>
                    <span className={styles.winnerTitle}>{first.title}</span>
                    <span className={styles.winnerAction}>Ver podio</span>
                  </span>
                </button>
              ) : (
                <p className={styles.pending}>Sin resultados publicados</p>
              )}
            </article>
          );
        })}
      </div>
      {photos.length > 0 && <PhotoViewer ref={viewer} />}
    </>
  );
}
