"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./home.module.css";

const photograph = {
  src: "/photographs/foto-del-mes-agosto-2026.jpg",
  author: "Hector Urizar",
  month: "Agosto 2026",
  theme: "Flor minimalista (color)",
  alt: "Flores en una copa de cristal, iluminadas sobre una superficie clara con una larga sombra diagonal.",
};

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
            x1={Math.sin(angle) * 96}
            y1={-Math.cos(angle) * 96}
            x2={Math.sin(angle) * inside}
            y2={-Math.cos(angle) * inside}
            stroke="currentColor"
            strokeWidth="0.6"
          />
        );
      })}
      {["1.4", "2", "2.8", "4", "5.6", "8", "11", "16"].map((value, i) => (
        <text
          key={value}
          x={Math.sin((i * Math.PI) / 4) * 81}
          y={-Math.cos((i * Math.PI) / 4) * 81 + 2}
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

export function FeaturedPhotograph() {
  const [failed, setFailed] = useState(false);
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
    const update = () => {
      frame = 0;
      if (element.dataset.reveal !== "true") return;
      const distance = element.offsetHeight - window.innerHeight;
      const progress =
        distance > 0
          ? Math.min(
              1,
              Math.max(0, -element.getBoundingClientRect().top / distance),
            )
          : 1;
      element.style.setProperty("--reveal", String(progress));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const configure = () => {
      if (disposed) return;
      element.dataset.reveal = String(!motion.matches && !failed);
      // A short landscape viewport must scroll normally rather than trap the caption.
      const spacing = getComputedStyle(content);
      const neededHeight =
        figure.getBoundingClientRect().height +
        parseFloat(spacing.paddingTop) +
        parseFloat(spacing.paddingBottom);
      if (neededHeight > window.innerHeight + 1)
        element.dataset.reveal = "false";
      element.style.setProperty("--reveal", "1");
      schedule();
    };
    configure();
    void document.fonts.ready.then(configure);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", configure);
    motion.addEventListener("change", configure);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", configure);
      motion.removeEventListener("change", configure);
    };
  }, [failed]);

  return (
    <section
      id="foto-del-mes"
      ref={feature}
      className={styles.feature}
      aria-labelledby="photo-title"
    >
      <div ref={stage} className={styles.photographStage}>
        <figure ref={composition} className={styles.featureContent}>
          <div className={styles.viewfinder}>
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
                  width={720}
                  height={540}
                  unoptimized
                  fetchPriority="high"
                  loading="eager"
                  className={styles.photograph}
                  onError={() => setFailed(true)}
                />
              )}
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
                          points={`${Math.sin(a) * 16},${-Math.cos(a) * 16} ${Math.sin(b) * 16},${-Math.cos(b) * 16} ${Math.sin(b) * 220},${-Math.cos(b) * 220} ${Math.sin(a) * 220},${-Math.cos(a) * 220}`}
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
            <p className={styles.captionLabel}>Fotografía de archivo</p>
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
