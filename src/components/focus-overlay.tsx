"use client";

import { useEffect, useRef } from "react";
import styles from "./focus-overlay.module.css";

/** Decorative camera focus; its containing block must match the rendered image. */
export function FocusOverlay({ active }: { active: boolean }) {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const update = () => {
      element.dataset.running = String(
        active && visible && !document.hidden && !motion.matches,
      );
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
        update();
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    motion.addEventListener("change", update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      motion.removeEventListener("change", update);
      element.dataset.running = "false";
    };
  }, [active]);

  return (
    <div
      ref={layer}
      className={styles.layer}
      data-focus-layer
      aria-hidden="true"
    >
      <span className={styles.reticle} />
    </div>
  );
}
