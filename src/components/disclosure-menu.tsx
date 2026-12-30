"use client";

import { useEffect, useRef } from "react";
import styles from "./disclosure-menu.module.css";

/**
 * Native disclosure for compact headers: works before hydration and without
 * scripts. The caller places the panel and decides at which widths it shows.
 */
export function DisclosureMenu({
  panelId,
  compactQuery,
  className,
  children,
}: {
  panelId: string;
  compactQuery: string;
  className: string;
  children: React.ReactNode;
}) {
  const container = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    const compact = window.matchMedia(compactQuery);
    const close = () => {
      if (container.current) container.current.open = false;
    };
    const resized = () => {
      if (!compact.matches) close();
    };
    const outside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !container.current?.open) return;
      close();
      trigger.current?.focus({ preventScroll: true });
    };
    compact.addEventListener("change", resized);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      compact.removeEventListener("change", resized);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [compactQuery]);

  return (
    <details
      ref={container}
      className={`${styles.menu} ${className}`}
      onClick={(event) => {
        // Following any link closes the menu, including same-page sections.
        if (event.target instanceof Element && event.target.closest("a"))
          event.currentTarget.open = false;
      }}
    >
      <summary
        ref={trigger}
        role="button"
        className={styles.toggle}
        aria-controls={panelId}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path className={styles.bars} d="M4 6h16M4 12h16M4 18h16" />
          <path className={styles.cross} d="M6 6l12 12M6 18L18 6" />
        </svg>
        Menú
      </summary>
      {children}
    </details>
  );
}
