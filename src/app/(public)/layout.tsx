import Link from "next/link";
import localFont from "next/font/local";
import { SiteBrand } from "../../components/site-brand";
import styles from "./public.module.css";
import { PublicNavigation } from "./public-navigation";

const display = localFont({
  src: [
    {
      path: "../../../public/fonts/Poppins-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../../public/fonts/Poppins-BoldItalic.ttf",
      weight: "700",
      style: "italic",
    },
  ],
  variable: "--font-public-display",
  display: "swap",
  preload: false,
});

export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`${styles.shell} ${display.variable}`}>
      <header className={styles.header}>
        <div className={styles.masthead}>
          <SiteBrand />
          <PublicNavigation />
        </div>
      </header>
      <main id="contenido" tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={`container ${styles.footerContent}`}>
          <SiteBrand />
          <p>
            Fotografía que nos reúne.
            <br />
            <span>Quetzaltenango · Guatemala</span>
          </p>
          <Link href="/ingresar">
            Área de socios <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
