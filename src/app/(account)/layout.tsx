import Link from "next/link";
import { SiteBrand } from "../../components/site-brand";

export default function AccountLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="account-shell">
      <div className="utility-bar">
        <div className="container">
          Quetzaltenango · Guatemala <span>Área de socios</span>
        </div>
      </div>
      <header className="account-header container">
        <SiteBrand />
        <nav aria-label="Navegación de socios">
          <Link href="/home">
            Volver a la galería <span aria-hidden="true">↗</span>
          </Link>
          <Link href="/mi-cuenta">Mi cuenta</Link>
          <Link href="/eventos">Eventos</Link>
          <Link href="/tablas">Liga</Link>
        </nav>
      </header>
      <main id="contenido" className="account-main container" tabIndex={-1}>
        {children}
      </main>
      <footer className="account-footer container">
        <span>Club Fotográfico Quetzaltenango</span>
        <span>Un espacio para nuestra mirada.</span>
      </footer>
    </div>
  );
}
