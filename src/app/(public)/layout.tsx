import Link from "next/link";
import { SiteBrand } from "../../components/site-brand";
import styles from "./public.module.css";

export default function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={styles.shell}>
      <div className="utility-bar">
        <div className="container">
          <span>Quetzaltenango · Guatemala</span>
          <nav aria-label="Acceso de socios">
            <Link href="/ingresar">
              Ingresar <span aria-hidden="true">↗</span>
            </Link>
            <Link href="/mi-cuenta">Mi cuenta</Link>
          </nav>
        </div>
      </div>
      <header className={styles.header}>
        <div className={`container ${styles.masthead}`}>
          <span className={styles.headerNote}>
            Una comunidad.
            <br />
            Muchas miradas.
          </span>
          <SiteBrand />
          <span className={styles.headerNote}>
            Club Fotográfico
            <br />
            Quetzaltenango, Guatemala
          </span>
        </div>
        <nav
          className={`container ${styles.navigation}`}
          aria-label="Navegación principal"
        >
          <Link href="/home" aria-current="page">
            Inicio
          </Link>
          <Link href="/home#foto-del-mes">Foto del mes</Link>
          <Link href="/home#cuadro-honor">Cuadro de honor</Link>
          <Link href="/home#galeria">Galería del mes</Link>
          <Link href="/home#sobre-nosotros">Sobre nosotros</Link>
          <Link href="/home#contacto">Contacto</Link>
        </nav>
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
