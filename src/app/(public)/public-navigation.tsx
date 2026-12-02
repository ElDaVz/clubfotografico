"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styles from "./public.module.css";

const links = [
  ["Inicio", "/home"],
  ["Agenda", "/agenda"],
  ["Foto del mes", "/home#foto-del-mes"],
  ["Ganadores del mes", "/home#ganadores-del-mes"],
  ["Galería del mes", "/home#galeria"],
  ["Sobre nosotros", "/home#sobre-nosotros"],
  ["Contacto", "/home#contacto"],
];

export function PublicNavigation() {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    // Keep the full navigation usable until JavaScript can operate the toggle.
    element.dataset.enhanced = "true";
    const mobile = window.matchMedia("(max-width: 65rem)");
    const resized = () => {
      if (!mobile.matches) setOpen(false);
    };
    mobile.addEventListener("change", resized);
    return () => {
      mobile.removeEventListener("change", resized);
      delete element.dataset.enhanced;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={container} className={styles.menu} data-open={open}>
      <button
        ref={trigger}
        type="button"
        className={styles.menuToggle}
        aria-expanded={open}
        aria-controls="public-navigation"
        onClick={() => setOpen(!open)}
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
          <path d={open ? "M6 6l12 12M6 18L18 6" : "M4 6h16M4 12h16M4 18h16"} />
        </svg>
        Menú
      </button>
      <nav
        id="public-navigation"
        className={styles.navigation}
        aria-label="Navegación principal"
      >
        {links.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {label}
          </Link>
        ))}
        <Link
          className={styles.login}
          href="/ingresar"
          onClick={() => setOpen(false)}
        >
          Ingresar
        </Link>
      </nav>
    </div>
  );
}
