"use client";

import { useEffect, useRef } from "react";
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
  const group = useRef<HTMLDivElement>(null);
  const viewer = useRef<PhotoViewerHandle>(null);
  useEffect(() => {
    const element = group.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 65rem), (pointer: coarse)");
    const entered = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            !entry.isIntersecting ||
            entry.intersectionRatio < 0.2 ||
            entered.has(entry.target)
          )
            continue;
          if (motion.matches || !small.matches) continue;
          entered.add(entry.target);
          (entry.target as HTMLElement).dataset.entered = "true";
          observer.unobserve(entry.target);
        }
      },
      { threshold: [0, 0.2] },
    );
    for (const card of element.children) observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        ref={group}
        className={styles.divisions}
        role="group"
        aria-label="Ganadores por división"
        tabIndex={0}
      >
        {(["Master", "A", "B", "C"] as const).map((division) => {
          const podium = photos
            .filter(
              (photo) =>
                photo.division === division &&
                (photo.author ? photo.place != null && photo.place <= 5 : true),
            )
            .sort((a, b) => (a.place ?? 1) - (b.place ?? 1));
          const first = podium.find(
            (photo) => !photo.author || photo.place === 1,
          );
          return (
            <article
              className={styles.division}
              key={division}
              aria-label={`División ${division}`}
            >
              {first ? (
                <button
                  type="button"
                  className={styles.winnerButton}
                  aria-label={`${first.author ? "Ver podio" : "Ver fotografía"} de División ${division}`}
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    viewer.current?.open(
                      first.author ? podium : [first],
                      0,
                      event.currentTarget,
                    )
                  }
                >
                  <div className={styles.winnerImage}>
                    <GalleryPhoto photo={first} />
                  </div>
                  <div className={styles.winnerDetails}>
                    <p className={styles.divisionLabel}>División {division}</p>
                    <h3 className={styles.winnerTitle}>{first.title}</h3>
                    <p className={styles.winnerRank}>1.º lugar</p>
                    <span className={styles.winnerAction}>
                      {first.author ? "Ver podio" : "Ver fotografía"}
                    </span>
                  </div>
                </button>
              ) : (
                <>
                  <div className={styles.winnerImage} aria-hidden="true" />
                  <div className={styles.winnerDetails}>
                    <h3 className={styles.divisionLabel}>
                      División {division}
                    </h3>
                    <p>Los cinco primeros lugares de esta división.</p>
                    <span className={styles.pending}>
                      Sin resultados publicados
                    </span>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
      {photos.length > 0 && <PhotoViewer ref={viewer} />}
    </>
  );
}
