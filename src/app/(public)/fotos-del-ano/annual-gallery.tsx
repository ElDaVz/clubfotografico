"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GalleryPhoto } from "../../../components/gallery-photo";
import {
  PhotoViewer,
  type PhotoViewerHandle,
} from "../../../components/photo-viewer";
import {
  annualCategories,
  annualLabels,
  type AnnualCategory,
  type AnnualPhotograph,
} from "../../../shared/annual-gallery";
import styles from "./annual-gallery.module.css";

function ApertureRing() {
  return (
    <svg
      className={styles.ring}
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

export function AnnualGallery({
  category,
  collections,
}: {
  category: AnnualCategory;
  collections: Record<AnnualCategory, AnnualPhotograph[]>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const viewer = useRef<PhotoViewerHandle>(null);
  const photos = collections[category];
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const activeYear = photos.some((photo) => photo.seasonYear === currentYear)
    ? currentYear
    : photos[0]?.seasonYear;
  function href(next: AnnualCategory) {
    return `/fotos-del-ano?categoria=${next}`;
  }
  useEffect(() => {
    const element = root.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const articles = [
      ...element.querySelectorAll<HTMLElement>("[data-motion]"),
    ];
    const visible = new Set<Element>();
    const sync = () => {
      for (const article of articles) {
        const active = visible.has(article) && !document.hidden;
        article.dataset.active = String(active);
        if (active || motion.matches) article.dataset.entered = "true";
      }
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      sync();
    });
    const focus = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting)
            setCurrentYear(Number((entry.target as HTMLElement).dataset.year));
      },
      { rootMargin: "-35% 0px -35% 0px" },
    );
    for (const article of articles) {
      observer.observe(article);
      if (category !== "color") focus.observe(article);
    }
    element.dataset.enhanced = "true";
    sync();
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      focus.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      delete element.dataset.enhanced;
    };
  }, [category]);

  useEffect(() => {
    if (category !== "color") return;
    const timeline =
      root.current?.querySelector<HTMLElement>("[data-timeline]");
    if (!timeline) return;
    const entries = [...timeline.querySelectorAll<HTMLElement>("[data-year]")];
    let frame = 0;
    const update = () => {
      frame = 0;
      const midpoint = window.innerHeight * 0.5;
      const box = timeline.getBoundingClientRect();
      const value = box.height > 0 ? (midpoint - box.top) / box.height : 0;
      timeline.style.setProperty(
        "--progress",
        String(Math.min(1, Math.max(0, value))),
      );
      let closest: HTMLElement | undefined;
      let distance = Infinity;
      for (const entry of entries) {
        const bounds = entry.getBoundingClientRect();
        const nextDistance = Math.abs(
          bounds.top + bounds.height / 2 - midpoint,
        );
        if (nextDistance < distance) {
          closest = entry;
          distance = nextDistance;
        }
      }
      if (closest) setCurrentYear(Number(closest.dataset.year));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(onScroll);
    resize.observe(timeline);
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [category]);

  return (
    <div ref={root} className={styles.page} data-category={category}>
      <header className={styles.hero}>
        <p className="eyebrow">Archivo del club</p>
        <h1>
          Fotos del <em>año.</em>
        </h1>
        <p className={styles.lead}>
          Color, blanco y negro y Master Shot. Una mirada a las imágenes que
          marcaron cada temporada.
        </p>
        <div className={styles.cards}>
          {annualCategories.map((key) => {
            const list = collections[key];
            const cover = list.at(-1);
            return (
              <Link
                href={href(key)}
                scroll={false}
                key={key}
                className={styles.card}
                data-kind={key}
              >
                {cover && (
                  <div className={styles.cover} aria-hidden="true">
                    <GalleryPhoto photo={cover} />
                  </div>
                )}
                {(!cover || key === "master-shot") && <ApertureRing />}
                <div className={styles.cardCopy}>
                  <h2>{annualLabels[key]}</h2>
                  <p>
                    {list.length
                      ? `${list.length} fotografías · ${list[0].seasonYear}–${list[list.length - 1].seasonYear}`
                      : "Sin ganadoras publicadas"}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </header>
      <div id="archivo" className={styles.toolbar}>
        <nav
          aria-label="Categorías de Fotos del año"
          className={styles.categories}
        >
          {annualCategories.map((key) => (
            <Link
              key={key}
              href={href(key)}
              scroll={false}
              aria-current={key === category ? "page" : undefined}
            >
              <span className={styles.dot} data-kind={key} aria-hidden="true" />
              {annualLabels[key]}
            </Link>
          ))}
        </nav>
        <span className={styles.now} aria-live="polite">
          {activeYear ?? annualLabels[category]}
        </span>
      </div>
      <section
        aria-label={`Archivo · ${annualLabels[category]}`}
        className={styles.archive}
      >
        <div
          key={category}
          className={styles.archiveContent}
          data-archive-content
        >
          {photos.length === 0 ? (
            <div className={styles.empty}>
              <ApertureRing />
              <p className="eyebrow">
                {category === "master-shot" ? "Master Shot" : "Foto del año"}
              </p>
              <h2>{annualLabels[category]}</h2>
              <p>
                {category === "master-shot"
                  ? "Aquí se revelará la primera Master Shot del club. Una sola imagen, la más destacada del año."
                  : "Aún no hay fotografías en esta categoría."}
              </p>
            </div>
          ) : (
            <>
              {category === "color" && (
                <div
                  className={styles.backdrop}
                  data-backdrop
                  aria-hidden="true"
                >
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className={styles.layer}
                      data-on={photo.seasonYear === activeYear}
                      data-backdrop-year={photo.seasonYear}
                      style={{ backgroundImage: `url("${photo.src}")` }}
                    />
                  ))}
                </div>
              )}
              <div className={styles.intro} data-annual-intro>
                {category === "master-shot" && <ApertureRing />}
                <p className="eyebrow">
                  {category === "master-shot"
                    ? "Una imagen por temporada"
                    : "Foto del año"}
                </p>
                <h2>{annualLabels[category]}</h2>
              </div>
              {category === "master-shot" && (
                <nav className={styles.rail} aria-label="Años de Master Shot">
                  {photos.map((photo) => (
                    <a
                      key={photo.id}
                      href={`#temporada-${photo.seasonYear}`}
                      aria-current={
                        currentYear === photo.seasonYear
                          ? "location"
                          : undefined
                      }
                    >
                      {photo.seasonYear}
                      <i aria-hidden="true" />
                    </a>
                  ))}
                </nav>
              )}
              <div className={styles.timeline} data-timeline>
                {photos.map((photo, index) => (
                  <article
                    key={photo.id}
                    id={`temporada-${photo.seasonYear}`}
                    className={styles.entry}
                    data-motion
                    data-year={photo.seasonYear}
                    data-current={photo.seasonYear === activeYear}
                    data-orientation={
                      photo.width > photo.height
                        ? "landscape"
                        : photo.width < photo.height
                          ? "portrait"
                          : "square"
                    }
                    style={
                      { "--ratio": photo.width / photo.height } as CSSProperties
                    }
                  >
                    {category === "master-shot" && (
                      <div
                        className={styles.ambient}
                        data-ambient
                        aria-hidden="true"
                        style={
                          {
                            "--ambient-image": `url("${photo.src}")`,
                          } as CSSProperties
                        }
                      />
                    )}
                    {category !== "color" && (
                      <span className={styles.node} aria-hidden="true">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    )}
                    <p className={styles.backYear} aria-hidden="true">
                      {photo.seasonYear}
                    </p>
                    <figure className={styles.artwork}>
                      <button
                        type="button"
                        aria-label={`Ampliar ${photo.title} · ${photo.seasonYear}`}
                        aria-haspopup="dialog"
                        onClick={(event) =>
                          viewer.current?.open(
                            photos,
                            index,
                            event.currentTarget,
                          )
                        }
                      >
                        <GalleryPhoto photo={photo} />
                      </button>
                      {category === "color" && (
                        <span
                          className={styles.node}
                          data-photo-number
                          aria-hidden="true"
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                      )}
                    </figure>
                    <div className={styles.caption}>
                      <p className={styles.year} data-year-label>
                        {photo.seasonYear}
                      </p>
                      <p className="eyebrow">{annualLabels[category]}</p>
                      <h3>{photo.title}</h3>
                      <p>{photo.author}</p>
                      {(photo.settings.aperture ||
                        photo.settings.shutter ||
                        photo.settings.iso > 0) && (
                        <p className={styles.specs}>
                          {[
                            photo.settings.aperture,
                            photo.settings.shutter,
                            photo.settings.iso > 0
                              ? `ISO ${photo.settings.iso}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      {category === "master-shot" && (
                        <span className={styles.tag}>
                          {photo.category === "color"
                            ? "Color"
                            : "Blanco y negro"}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <footer className={styles.end}>
                <p className="eyebrow">Sigue el recorrido</p>
                <h2>
                  La siguiente <em>imagen</em>
                  <br />
                  todavía se está revelando.
                </h2>
              </footer>
            </>
          )}
        </div>
      </section>
      <PhotoViewer ref={viewer} />
    </div>
  );
}
