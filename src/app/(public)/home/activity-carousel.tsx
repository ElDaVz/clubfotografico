"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { clubActivities } from "../../../shared/club-activities";
import {
  PhotoViewer,
  type PhotoViewerHandle,
} from "../../../components/photo-viewer";
import styles from "./activity-carousel.module.css";

export function ActivityCarousel() {
  const section = useRef<HTMLElement>(null);
  const viewer = useRef<PhotoViewerHandle>(null);
  const wall = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = section.current;
    const viewport = wall.current;
    const sequence = viewport?.firstElementChild?.firstElementChild;
    if (!element || !viewport || !sequence) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
    let visible = false;
    let touching = false;
    let interacting = false;
    let span = 0;
    let frame = 0;
    let last = 0;
    let carry = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;

    function normalize() {
      if (!span) return;
      const x = viewport!.scrollLeft;
      if (x < span / 2 || x >= span * 2)
        viewport!.scrollLeft = span + ((((x - span) % span) + span) % span);
    }
    function sync() {
      const paused =
        !visible ||
        document.hidden ||
        motion.matches ||
        interacting ||
        (mouse.matches && viewport!.matches(":hover")) ||
        viewport!.matches(":focus-visible") ||
        !!viewport!.querySelector(":focus-visible");
      element!.dataset.paused = String(paused);
      if (paused) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        carry = 0;
      } else if (!frame) frame = requestAnimationFrame(advance);
    }
    function advance(now: number) {
      frame = 0;
      if (last && span) {
        // Preserve subpixel travel on displays with a high refresh rate.
        const distance = (Math.min(now - last, 64) * span) / 110000 + carry;
        const before = viewport!.scrollLeft;
        viewport!.scrollLeft += distance;
        carry = distance - (viewport!.scrollLeft - before);
        normalize();
      }
      last = now;
      frame = requestAnimationFrame(advance);
    }
    function settle() {
      clearTimeout(idle);
      if (!touching)
        idle = setTimeout(() => {
          interacting = false;
          sync();
        }, 250);
    }
    function begin() {
      interacting = true;
      sync();
      settle();
    }
    function down() {
      touching = true;
      begin();
    }
    function up() {
      touching = false;
      settle();
    }
    function scroll() {
      normalize();
      if (interacting) settle();
    }
    function resize() {
      const next = sequence!.getBoundingClientRect().width;
      if (!next) return;
      const fraction = span
        ? ((((viewport!.scrollLeft - span) % span) + span) % span) / span
        : 0;
      span = next;
      viewport!.scrollLeft = span * (1 + fraction);
    }
    resize();
    element.dataset.loop = "ready";
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const sizes = new ResizeObserver(resize);
    observer.observe(element);
    sizes.observe(sequence);
    viewport.addEventListener("scroll", scroll, { passive: true });
    viewport.addEventListener("wheel", begin, { passive: true });
    viewport.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    viewport.addEventListener("pointerenter", sync);
    viewport.addEventListener("pointerleave", sync);
    viewport.addEventListener("focusin", sync);
    viewport.addEventListener("focusout", sync);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      observer.disconnect();
      sizes.disconnect();
      viewport.removeEventListener("scroll", scroll);
      viewport.removeEventListener("wheel", begin);
      viewport.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      viewport.removeEventListener("pointerenter", sync);
      viewport.removeEventListener("pointerleave", sync);
      viewport.removeEventListener("focusin", sync);
      viewport.removeEventListener("focusout", sync);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  return (
    <section
      ref={section}
      className={styles.carousel}
      aria-label="Actividades del club"
      data-paused="true"
    >
      <div
        ref={wall}
        className={styles.wall}
        tabIndex={0}
        role="group"
        aria-label="Fotografías de actividades del club"
      >
        <div className={styles.track}>
          {[0, 1, 2].map((copy) => (
            <div
              key={String(copy)}
              className={styles.sequence}
              aria-hidden={copy !== 1 || undefined}
            >
              {clubActivities.map((photo, index) => (
                <figure key={photo.id} className={styles.print}>
                  <button
                    type="button"
                    tabIndex={copy !== 1 ? -1 : 0}
                    aria-label={`Ampliar ${photo.title}`}
                    aria-haspopup="dialog"
                    onClick={(event) => {
                      viewer.current?.open(
                        [...clubActivities],
                        index,
                        event.currentTarget,
                      );
                    }}
                  >
                    <Image
                      src={photo.thumbnail}
                      alt={copy !== 1 ? "" : photo.alt}
                      width={photo.width}
                      height={photo.height}
                      unoptimized
                      loading="lazy"
                    />
                  </button>
                </figure>
              ))}
            </div>
          ))}
        </div>
      </div>
      <PhotoViewer ref={viewer} />
    </section>
  );
}
