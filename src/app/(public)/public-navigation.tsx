"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { InitialsAvatar } from "../../components/initials-avatar";
import styles from "./public.module.css";

const links = [
  ["Inicio", "/home"],
  ["Agenda", "/agenda"],
  ["Foto del mes", "/home#foto-del-mes"],
  ["Ganadores del mes", "/home#ganadores-del-mes"],
  ["Galería del mes", "/home#galeria"],
  ["Fotos del año", "/fotos-del-ano"],
  ["Sobre nosotros", "/home#sobre-nosotros"],
  ["Contacto", "/home#contacto"],
];

export function PublicNavigation({
  account,
}: {
  account?: { name: string; division?: string };
}) {
  const container = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const close = () => {
    if (container.current) container.current.open = false;
  };

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 75rem)");
    const resized = () => {
      if (!mobile.matches && container.current) container.current.open = false;
    };
    const outside = (event: Event) => {
      const element = container.current;
      if (
        element?.open &&
        event.target instanceof Node &&
        !element.contains(event.target)
      )
        element.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !container.current?.open) return;
      container.current.open = false;
      trigger.current?.focus({ preventScroll: true });
    };
    mobile.addEventListener("change", resized);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      mobile.removeEventListener("change", resized);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const navigationLinks = links.map(([label, href]) => (
    <Link
      key={href}
      href={href}
      className={href === "/ingresar" ? styles.login : undefined}
      aria-current={
        pathname === href ||
        (href === "/agenda" && pathname.startsWith("/agenda/"))
          ? "page"
          : undefined
      }
      onClick={close}
    >
      {label}
    </Link>
  ));

  return (
    <>
      <nav
        className={`${styles.navigation} ${styles.desktopNavigation}`}
        aria-label="Navegación principal"
      >
        {navigationLinks}
        {account ? (
          <Link
            href="/mi-cuenta"
            aria-label={`Mi cuenta: ${account.name}`}
            onClick={close}
          >
            <InitialsAvatar name={account.name} division={account.division} />
          </Link>
        ) : (
          <Link href="/ingresar" className={styles.login} onClick={close}>
            Ingresar
          </Link>
        )}
      </nav>
      <details ref={container} className={styles.menu}>
        <summary
          ref={trigger}
          role="button"
          className={styles.menuToggle}
          aria-controls="public-navigation"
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
            <path className={styles.menuBars} d="M4 6h16M4 12h16M4 18h16" />
            <path className={styles.menuCross} d="M6 6l12 12M6 18L18 6" />
          </svg>
          Menú
        </summary>
        <nav
          id="public-navigation"
          className={styles.navigation}
          aria-label="Navegación principal"
        >
          {navigationLinks}
          {account ? (
            <Link
              href="/mi-cuenta"
              aria-label={`Mi cuenta: ${account.name}`}
              onClick={close}
            >
              <InitialsAvatar name={account.name} division={account.division} />
            </Link>
          ) : (
            <Link href="/ingresar" className={styles.login} onClick={close}>
              Ingresar
            </Link>
          )}
        </nav>
      </details>
    </>
  );
}
