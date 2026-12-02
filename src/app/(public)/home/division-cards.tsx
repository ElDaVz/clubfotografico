"use client";

import { useEffect, useRef } from "react";
import styles from "./home.module.css";

export function DivisionCards() {
  const group = useRef<HTMLDivElement>(null);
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
    <div ref={group} className={styles.divisions}>
      {(["Master", "A", "B", "C"] as const).map((division) => (
        <article
          className={styles.division}
          key={division}
          aria-label={`División ${division}`}
        >
          <div className={styles.divisionFrame} aria-hidden="true">
            {division}
          </div>
          <h3 className={styles.divisionLabel}>División {division}</h3>
          <p>Los tres primeros lugares de esta división.</p>
          <span className={styles.pending}>Sin resultados publicados</span>
        </article>
      ))}
    </div>
  );
}
