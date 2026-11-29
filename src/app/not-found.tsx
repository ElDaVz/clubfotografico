import Link from "next/link";

export default function NotFound() {
  return (
    <main id="contenido" className="account-main container" tabIndex={-1}>
      <p className="eyebrow">Club Fotográfico Quetzaltenango · 404</p>
      <h1>No encontramos esta página.</h1>
      <p className="muted">
        Puedes volver a la galería o ingresar a tu cuenta.
      </p>
      <div className="toolbar">
        <Link href="/home">Volver al inicio</Link>
        <Link href="/ingresar">Ingresar</Link>
      </div>
    </main>
  );
}
