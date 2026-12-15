"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./account-nav.module.css";

const links = [
  { href: "/home", label: "Volver a la galería", arrow: true },
  { href: "/mi-cuenta", label: "Mi cuenta" },
  { href: "/eventos", label: "Eventos" },
  { href: "/tablas", label: "Liga" },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegación de socios" className={styles.nav}>
      {links.map(({ href, label, arrow }) => (
        <Link
          key={href}
          href={href}
          className={styles.link}
          aria-current={
            pathname === href || pathname.startsWith(`${href}/`)
              ? "page"
              : undefined
          }
        >
          {label}
          {arrow ? <span aria-hidden="true"> ↗</span> : null}
        </Link>
      ))}
    </nav>
  );
}
