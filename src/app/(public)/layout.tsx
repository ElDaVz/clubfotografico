import Link from "next/link";
import { SiteBrand } from "../../components/site-brand";
import styles from "./public.module.css";

export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.masthead}>
          <SiteBrand />
          <nav className={styles.navigation} aria-label="Navegación principal">
            <Link href="/home" aria-current="page">
              Inicio
            </Link>
            <Link href="/agenda">Agenda</Link>
            <Link href="/home#foto-del-mes">Foto del mes</Link>
            <Link href="/home#ganadores-del-mes">Ganadores del mes</Link>
            <Link href="/home#galeria">Galería del mes</Link>
            <Link href="/home#sobre-nosotros">Sobre nosotros</Link>
            <Link href="/home#contacto">Contacto</Link>
          </nav>
          <Link className={styles.login} href="/ingresar">
            Ingresar
          </Link>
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
