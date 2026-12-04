"use client";

import { Fragment, useEffect, useRef, type CSSProperties } from "react";
import styles from "./hero-title.module.css";

const lines = [
  [
    { text: "Compartiendo", index: 0 },
    { text: "lo", index: 1 },
    { text: "que", index: 2 },
  ],
  [
    { text: "nuestros", index: 3 },
    { text: "ojos", index: 4 },
    { text: "ven.", index: 5 },
  ],
];

export function HeroTitle() {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    const title = root?.querySelector("h1");
    if (!root || !title) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const titleLines = [
      ...title.querySelectorAll<HTMLElement>(":scope > span"),
    ];
    const eyes = [...root.querySelectorAll<HTMLElement>(`[data-hero-eye]`)];
    let dead = false;
    let visible = false;
    let frame = 0;
    let fontPx = 100;
    let travel = 0;
    let pointerX = 0;
    let pointerY = 0;
    let lastMove = -Infinity;
    let previousProgress = -1;
    const started = performance.now();

    function measure() {
      if (dead) return;
      fontPx = parseFloat(getComputedStyle(title!).fontSize);
      const bounds = root!.getBoundingClientRect();
      const forward = Math.max(
        0,
        Math.min(
          innerWidth * 0.09,
          bounds.width - (titleLines[0]?.offsetWidth ?? bounds.width),
        ),
      );
      const backward = Math.max(
        0,
        Math.min(innerWidth * 0.09, bounds.left - 8),
      );
      root!.style.setProperty("--ht-forward", `${forward}px`);
      root!.style.setProperty("--ht-backward", `${backward}px`);
    }
    function calibrate() {
      if (dead) return;
      const context = document.createElement("canvas").getContext("2d");
      if (!context) return;
      const font = getComputedStyle(title!);
      context.font = `${font.fontWeight} 100px ${font.fontFamily}`;
      const metrics = context.measureText("o");
      const inkWidth =
        (metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) / 100;
      const ascent = metrics.actualBoundingBoxAscent / 100;
      const descent = metrics.actualBoundingBoxDescent / 100;
      const fontAscent = Number.isFinite(metrics.fontBoundingBoxAscent)
        ? metrics.fontBoundingBoxAscent / 100
        : ascent;
      root!.style.setProperty(
        "--ht-cx",
        String(
          (metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft) /
            200,
        ),
      );
      root!.style.setProperty(
        "--ht-cy",
        String(fontAscent - (ascent - descent) / 2),
      );
      root!.style.setProperty("--ht-pd", String(inkWidth * 0.27));
      travel = inkWidth * 0.075;
      root!.dataset.calibrated = "true";
      measure();
    }
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      root!.dataset.running = "false";
    }
    function pause(reset: boolean) {
      stop();
      if (!reset) return;
      root!.style.setProperty("--ht-progress", "0");
      previousProgress = 0;
      for (const eye of eyes) {
        eye.style.setProperty("--ht-px", "0px");
        eye.style.setProperty("--ht-py", "0px");
        eye.style.setProperty("--ht-blink", "1");
      }
    }
    function loop(time: number) {
      frame = 0;
      if (dead) return;
      // A frame can observe the new preference before its change event arrives.
      // Both paths must publish the same paused state and reset the same values.
      if (!visible || document.hidden || motion.matches) {
        pause(motion.matches);
        return;
      }
      const idle = time - lastMove > 2500;
      const positions = eyes.map((eye, index) => {
        if (idle)
          return {
            x: Math.sin(time / 1300 + index) * 0.9,
            y: Math.cos(time / 1700) * 0.5,
          };
        const bounds = eye.getBoundingClientRect();
        const x = pointerX - (bounds.left + bounds.width / 2);
        const y = pointerY - (bounds.top + bounds.height / 2);
        const distance = Math.hypot(x, y) || 1;
        const strength = Math.min(distance / 260, 1);
        return { x: (x / distance) * strength, y: (y / distance) * strength };
      });
      const progress = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.9)));
      if (progress !== previousProgress) {
        root!.style.setProperty("--ht-progress", String(progress));
        previousProgress = progress;
      }
      positions.forEach(({ x, y }, index) => {
        eyes[index].style.setProperty(
          "--ht-px",
          `${(x * travel * fontPx).toFixed(2)}px`,
        );
        eyes[index].style.setProperty(
          "--ht-py",
          `${(y * travel * fontPx).toFixed(2)}px`,
        );
        eyes[index].style.setProperty(
          "--ht-blink",
          (time - started) % 4200 < 150 ? "0.1" : "1",
        );
      });
      frame = requestAnimationFrame(loop);
    }
    function sync() {
      if (dead) return;
      pause(motion.matches);
      if (!motion.matches && visible && !document.hidden) {
        root!.dataset.running = "true";
        frame = requestAnimationFrame(loop);
      }
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      lastMove = performance.now();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    intersection.observe(root);
    measure();
    void document.fonts.ready.then(calibrate);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      dead = true;
      stop();
      resize.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  const renderLines = () =>
    lines.map((words, index) => (
      <span className={styles.line} key={index}>
        {words.map(({ text, index: wordIndex }, position) => (
          <Fragment key={text}>
            {position > 0 ? " " : null}
            <span className={styles.word}>
              <span style={{ "--index": wordIndex } as CSSProperties}>
                {text === "ojos"
                  ? [...text].map((letter, letterIndex) =>
                      letter === "o" ? (
                        <span
                          className={styles.eye}
                          data-hero-eye
                          key={letterIndex}
                        >
                          o<i aria-hidden="true" />
                        </span>
                      ) : (
                        <Fragment key={letterIndex}>{letter}</Fragment>
                      ),
                    )
                  : text}
              </span>
            </span>
          </Fragment>
        ))}
      </span>
    ));

  return (
    <div ref={rootRef} className={styles.root} data-hero-title>
      <h1
        id="home-title"
        className={styles.heading}
        aria-label="Compartiendo lo que nuestros ojos ven."
      >
        {renderLines()}
      </h1>
    </div>
  );
}
