"use client";

import Image from "next/image";
import { PhotoInspection } from "../../../components/photo-inspection";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./featured-photograph.module.css";

type Photograph = {
  src: string;
  light?: string;
  blur?: string;
  width: number;
  height: number;
  author: string;
  month: string;
  theme: string;
  alt: string;
  title?: string;
};

const archive: Photograph = {
  src: "/photographs/foto-del-mes-agosto-2026.jpg",
  width: 720,
  height: 540,
  author: "Hector Urizar",
  month: "Agosto 2026",
  theme: "Flor minimalista (color)",
  alt: "Flores en una copa de cristal, iluminadas sobre una superficie clara con una larga sombra diagonal.",
};

const apertures = ["1.4", "2", "2.8", "4", "5.6", "8", "11", "16"];

export function FeaturedPhotograph({ published }: { published?: Photograph }) {
  const photograph = published ?? archive;
  const [failed, setFailed] = useState(false);
  const [natural, setNatural] = useState({
    width: photograph.width,
    height: photograph.height,
  });
  const feature = useRef<HTMLElement>(null);
  const ratio = natural.width / natural.height;

  useEffect(() => {
    const element = feature.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let started = false;
    let visible = false;
    let mediaReady = failed;
    let observer: IntersectionObserver | null = null;
    let image: HTMLImageElement | null = null;

    element.dataset.ready = "true";

    const setSuspended = (value: boolean) => {
      const next = value ? "true" : "false";
      if (element.dataset.suspended !== next) element.dataset.suspended = next;
    };
    const finish = () => {
      started = true;
      element.dataset.opening = "done";
      setSuspended(false);
      observer?.disconnect();
    };
    const begin = () => {
      if (
        started ||
        disposed ||
        document.hidden ||
        motion.matches ||
        !mediaReady
      )
        return;
      started = true;
      setSuspended(false);
      element.dataset.opening = "running";
      // Wait for the browser to build the CSS animations before observing them.
      window.requestAnimationFrame(() => {
        if (disposed || element.dataset.opening !== "running") return;
        const running = element.getAnimations({ subtree: true });
        if (running.length === 0) {
          finish();
          return;
        }
        void Promise.all(
          running.map((animation) => animation.finished.catch(() => undefined)),
        ).then(() => {
          if (!disposed && element.dataset.opening === "running") finish();
        });
      });
    };
    const mediaLoaded = () => {
      mediaReady = true;
      if (visible) begin();
    };
    const syncVisibility = () => {
      if (disposed) return;
      if (document.hidden) {
        if (started && element.dataset.opening === "running")
          setSuspended(true);
        return;
      }
      if (started && element.dataset.opening === "running")
        setSuspended(!visible);
      else if (visible) begin();
    };
    const motionChange = () => {
      if (disposed) return;
      if (motion.matches) finish();
      else if (visible) begin();
    };

    if (failed || motion.matches) {
      finish();
    } else {
      element.dataset.opening = "idle";
      setSuspended(false);
      image = element.querySelector("img");
      if (!image) mediaReady = true;
      else if (image.complete) {
        if (image.naturalWidth > 0) mediaReady = true;
        else setFailed(true);
      } else image.addEventListener("load", mediaLoaded, { once: true });

      if (typeof IntersectionObserver === "undefined") {
        visible = true;
        begin();
      } else {
        observer = new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            visible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
            if (!started) {
              if (visible) begin();
              return;
            }
            if (element.dataset.opening === "running")
              setSuspended(!visible || document.hidden);
          },
          { threshold: [0, 0.2, 0.5] },
        );
        observer.observe(element);
      }
      document.addEventListener("visibilitychange", syncVisibility);
      motion.addEventListener("change", motionChange);
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      motion.removeEventListener("change", motionChange);
      image?.removeEventListener("load", mediaLoaded);
    };
  }, [failed]);

  return (
    <section
      id="foto-del-mes"
      ref={feature}
      className={styles.feature}
      aria-labelledby="photo-title"
    >
      {!failed && (
        <div
          className={styles.ambient}
          data-ambient
          aria-hidden="true"
          style={{
            backgroundImage: `url(${photograph.light ?? photograph.src})`,
          }}
        />
      )}
      <div className={styles.stage}>
        <figure
          className={styles.figure}
          style={{ "--photo-ratio": ratio } as CSSProperties}
        >
          <div className={styles.mat}>
            <div
              className={styles.frame}
              style={{ "--photo-ratio": ratio } as CSSProperties}
            >
              {failed ? (
                <p role="status" className={styles.unavailable}>
                  Fotografía no disponible
                </p>
              ) : (
                <>
                  <PhotoInspection
                    photo={{
                      id: photograph.src,
                      src: photograph.src,
                      light: photograph.light,
                      title:
                        photograph.title ??
                        `Foto del mes · ${photograph.month}`,
                      alt: photograph.alt,
                      author: photograph.author,
                      width: photograph.width,
                      height: photograph.height,
                      context: `Foto del mes · ${photograph.month}`,
                    }}
                  >
                    <Image
                      src={photograph.light ?? photograph.src}
                      placeholder={photograph.blur ? "blur" : "empty"}
                      blurDataURL={photograph.blur}
                      alt={photograph.alt}
                      width={photograph.width}
                      height={photograph.height}
                      unoptimized
                      fetchPriority="high"
                      loading="eager"
                      className={styles.image}
                      onError={() => setFailed(true)}
                      onLoad={(event) => {
                        const { naturalWidth: width, naturalHeight: height } =
                          event.currentTarget;
                        if (width > 0 && height > 0)
                          setNatural({ width, height });
                      }}
                    />
                  </PhotoInspection>
                  <span
                    className={styles.focus}
                    data-focus
                    aria-hidden="true"
                  />
                </>
              )}
            </div>
          </div>
          {!failed && (
            <div className={styles.scale} aria-hidden="true">
              <i className={styles.marker} data-marker />
              <div className={styles.ticks} />
              <div className={styles.labels}>
                {apertures.map((value) => (
                  <span
                    key={value}
                    className={value === "2.8" ? styles.active : undefined}
                  >
                    f/{value}
                  </span>
                ))}
              </div>
            </div>
          )}
        </figure>
        <div className={styles.caption}>
          <p className="eyebrow">{photograph.month} · Una mirada del club</p>
          <h1 id="photo-title">
            Foto del <em>mes.</em>
          </h1>
          <div className={styles.plaque}>
            <p className={styles.winner}>Ganadora</p>
            <p className={styles.author}>{photograph.author}</p>
            <p className={styles.subtitle}>
              {published?.title ?? "Fotografía de archivo"}
            </p>
            <dl className={styles.details}>
              {photograph.theme && (
                <div>
                  <dt>Tema</dt>
                  <dd>{photograph.theme}</dd>
                </div>
              )}
              <div>
                <dt>Fecha</dt>
                <dd>{photograph.month}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
