"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FocusOverlay } from "../../../components/focus-overlay";
import styles from "./home.module.css";

const archive = {
  src: "/photographs/foto-del-mes-agosto-2026.jpg",
  width: 720,
  height: 540,
  author: "Hector Urizar",
  month: "Agosto 2026",
  theme: "Flor minimalista (color)",
  alt: "Flores en una copa de cristal, iluminadas sobre una superficie clara con una larga sombra diagonal.",
};

function coordinate(value: number) {
  return value.toFixed(4);
}

function ApertureDial() {
  return (
    <svg
      className={styles.apertureDial}
      viewBox="-100 -100 200 200"
      aria-hidden="true"
    >
      <circle r="96" fill="none" stroke="currentColor" />
      {Array.from({ length: 72 }, (_, i) => {
        const angle = (i * Math.PI) / 36;
        const inside = i % 9 === 0 ? 87 : 92;
        return (
          <line
            key={i}
            x1={coordinate(Math.sin(angle) * 96)}
            y1={coordinate(-Math.cos(angle) * 96)}
            x2={coordinate(Math.sin(angle) * inside)}
            y2={coordinate(-Math.cos(angle) * inside)}
            stroke="currentColor"
            strokeWidth="0.6"
          />
        );
      })}
      {["1.4", "2", "2.8", "4", "5.6", "8", "11", "16"].map((value, i) => (
        <text
          key={value}
          x={coordinate(Math.sin((i * Math.PI) / 4) * 81)}
          y={coordinate(-Math.cos((i * Math.PI) / 4) * 81 + 2)}
          textAnchor="middle"
          fontSize="5"
          fill="currentColor"
        >
          ƒ/{value}
        </text>
      ))}
    </svg>
  );
}

export function FeaturedPhotograph({ published }: { published?: typeof archive & { title: string } }) {
  const photograph = published ?? archive;
  const [failed, setFailed] = useState(false);
  const [imageSize, setImageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [focusReady, setFocusReady] = useState(false);
  const size = imageSize ?? photograph;
  const feature = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const composition = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = feature.current;
    const content = stage.current;
    const figure = composition.current;
    if (!element || !content || !figure) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let disposed = false;
    let visible = true;
    let start = 0;
    let distance = 0;
    let lastProgress = -1;
    let focusActive: boolean | undefined;
    let layout = "";
    const layoutKey = () =>
      `${element.clientWidth}:${element.offsetHeight}:${content.offsetHeight}:${figure.offsetHeight}`;
    const update = () => {
      frame = 0;
      if (disposed || document.hidden) return;
      const enabled = element.dataset.reveal === "true";
      const progress = enabled
        ? distance > 0
          ? Math.min(1, Math.max(0, (window.scrollY - start) / distance))
          : 1
        : 0;
      if (progress !== lastProgress) {
        element.style.setProperty("--reveal", String(progress));
        lastProgress = progress;
      }
      // Once invisible, do not keep compositing the enlarged SVG or clipping the photo.
      const bladesVisible = String(enabled && progress < 8 / 11);
      const open = String(enabled && progress >= 0.95);
      if (element.dataset.bladesVisible !== bladesVisible)
        element.dataset.bladesVisible = bladesVisible;
      if (element.dataset.apertureOpen !== open)
        element.dataset.apertureOpen = open;
      const nextFocus = enabled && progress >= 0.95 && imageSize !== null;
      if (nextFocus !== focusActive) {
        focusActive = nextFocus;
        setFocusReady(nextFocus);
      }
    };
    const schedule = () => {
      if (!frame && visible && !document.hidden && !disposed)
        frame = window.requestAnimationFrame(update);
    };
    const configure = () => {
      if (disposed) return;
      element.dataset.reveal = String(!motion.matches && !failed);
      element.style.removeProperty("--photo-fit-width");
      element.style.removeProperty("--dial-overhang");
      const image = figure.querySelector("img");
      if (image && element.dataset.reveal === "true") {
        const spacing = getComputedStyle(content);
        const grid = getComputedStyle(figure);
        const stacked = window.matchMedia("(max-width: 65rem)").matches;
        const caption = figure.querySelector("figcaption");
        const availableHeight =
          content.clientHeight -
          parseFloat(spacing.paddingTop) -
          parseFloat(spacing.paddingBottom);
        const imageHeight =
          availableHeight -
          (stacked
            ? (caption?.getBoundingClientRect().height ?? 0) +
              parseFloat(grid.rowGap)
            : 0);
        const columnWidth = parseFloat(grid.gridTemplateColumns);
        const bounds = image.getBoundingClientRect();
        const ratio = size.width / size.height;
        // Reserve the full circular dial, not just the rectangular photograph.
        const width = Math.max(
          0,
          Math.min(
            bounds.width,
            columnWidth / 1.16,
            imageHeight / Math.max(1.16, 1 / ratio),
          ),
        );
        element.style.setProperty("--photo-fit-width", `${width}px`);
        element.style.setProperty(
          "--dial-overhang",
          `${Math.max(0, (width * 1.16 - width / ratio) / 2)}px`,
        );
        const neededHeight =
          figure.getBoundingClientRect().height +
          parseFloat(spacing.paddingTop) +
          parseFloat(spacing.paddingBottom);
        if (
          Math.min(width, width / ratio) < 160 ||
          neededHeight > content.clientHeight + 1
        )
          element.dataset.reveal = "false";
      }
      // Read geometry only when layout changes, never in the scroll frame.
      start = element.getBoundingClientRect().top + window.scrollY;
      distance = element.offsetHeight - content.offsetHeight;
      layout = layoutKey();
      // Publish the measured state together; never paint a fully open interim frame.
      window.cancelAnimationFrame(frame);
      update();
      element.dataset.ready = "true";
    };
    const resize = () => {
      // Safari's browser bars can emit resize without changing our svh layout.
      if (layoutKey() !== layout) configure();
    };
    const syncVisibility = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      if (!visible || document.hidden || disposed) return;
      start = element.getBoundingClientRect().top + window.scrollY;
      schedule();
    };
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncVisibility();
    });
    const observer = new ResizeObserver(resize);
    configure();
    observer.observe(element);
    observer.observe(content);
    observer.observe(figure);
    intersection.observe(element);
    void document.fonts.ready.then(configure);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", syncVisibility);
    motion.addEventListener("change", configure);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      intersection.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", syncVisibility);
      motion.removeEventListener("change", configure);
    };
  }, [failed, imageSize, size.width, size.height]);

  return (
    <section
      id="foto-del-mes"
      ref={feature}
      className={styles.feature}
      aria-labelledby="photo-title"
    >
      <div ref={stage} className={styles.photographStage}>
        <figure ref={composition} className={styles.featureContent}>
          <div
            className={styles.viewfinder}
            style={
              {
                "--photo-ratio": size.width / size.height,
                "--photo-width": `${size.width}px`,
              } as CSSProperties
            }
          >
            {!failed && <ApertureDial />}
            <div className={styles.photographFrame}>
              {failed ? (
                <p role="status" className={styles.photographError}>
                  Fotografía no disponible
                </p>
              ) : (
                <Image
                  src={photograph.src}
                  alt={photograph.alt}
                  width={photograph.width}
                  height={photograph.height}
                  unoptimized
                  fetchPriority="high"
                  loading="eager"
                  className={styles.photograph}
                  onError={() => setFailed(true)}
                  onLoad={(event) => {
                    const { naturalWidth: width, naturalHeight: height } =
                      event.currentTarget;
                    if (width > 0 && height > 0)
                      setImageSize({ width, height });
                  }}
                />
              )}
              {!failed && <FocusOverlay active={focusReady} />}
              {!failed && (
                <div className={styles.apertureHousing} aria-hidden="true">
                  <svg
                    className={styles.apertureBlades}
                    viewBox="-100 -100 200 200"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 8 }, (_, i) => {
                      const a = (i * Math.PI) / 4;
                      const b = ((i + 1) * Math.PI) / 4;
                      return (
                        <polygon
                          key={i}
                          points={`${coordinate(Math.sin(a) * 16)},${coordinate(-Math.cos(a) * 16)} ${coordinate(Math.sin(b) * 16)},${coordinate(-Math.cos(b) * 16)} ${coordinate(Math.sin(b) * 220)},${coordinate(-Math.cos(b) * 220)} ${coordinate(Math.sin(a) * 220)},${coordinate(-Math.cos(a) * 220)}`}
                          fill="#1a1a1a"
                          stroke="#615e58"
                          strokeWidth="0.5"
                        />
                      );
                    })}
                  </svg>
                </div>
              )}
            </div>
          </div>
          <figcaption className={styles.featureCaption}>
            <p className="eyebrow">{photograph.month} · Una mirada del club</p>
            <h2 id="photo-title">
              Foto del <em>mes.</em>
            </h2>
            <p className={styles.photographer}>{photograph.author}</p>
            <p className={styles.captionLabel}>{published ? published.title : "Fotografía de archivo"}</p>
            <dl className={styles.photographDetails}>
              <div>
                <dt>Tema</dt>
                <dd>{photograph.theme}</dd>
              </div>
              <div>
                <dt>Fecha</dt>
                <dd>{photograph.month}</dd>
              </div>
            </dl>
          </figcaption>
        </figure>
        <p className={styles.scrollHint} aria-hidden="true">
          Desplázate para abrir el diafragma <span>↓</span>
        </p>
      </div>
    </section>
  );
}
