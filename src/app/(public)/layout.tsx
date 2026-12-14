import Link from "next/link";
import { SiteBrand } from "../../components/site-brand";
import styles from "./public.module.css";
import { PublicNavigation } from "./public-navigation";

export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={styles.shell}>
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
