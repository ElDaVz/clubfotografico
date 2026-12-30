"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DisclosureMenu } from "../../components/disclosure-menu";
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
  const pathname = usePathname();
  const navigationLinks = links.map(([label, href]) => (
    <Link
      key={href}
      href={href}
      aria-current={
        pathname === href ||
        (href === "/agenda" && pathname.startsWith("/agenda/"))
          ? "page"
          : undefined
      }
    >
      {label}
    </Link>
  ));

  const accountLink = account ? (
    <Link href="/mi-cuenta" aria-label={`Mi cuenta: ${account.name}`}>
      <InitialsAvatar name={account.name} division={account.division} />
    </Link>
  ) : (
    <Link href="/ingresar" className={styles.login}>
      Ingresar
    </Link>
  );

  return (
    <>
      <nav
        className={`${styles.navigation} ${styles.desktopNavigation}`}
        aria-label="Navegación principal"
      >
        {navigationLinks}
        {accountLink}
      </nav>
      <DisclosureMenu
        panelId="public-navigation"
        compactQuery="(max-width: 75rem)"
        className={styles.menu}
      >
        <nav
          id="public-navigation"
          className={styles.navigation}
          aria-label="Navegación principal"
        >
          {navigationLinks}
          {accountLink}
        </nav>
      </DisclosureMenu>
    </>
  );
}
