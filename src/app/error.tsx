"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="contenido" className="account-main container" tabIndex={-1}>
      <section className="panel">
        <h1>No fue posible cargar esta página</h1>
        <p>
          Intenta de nuevo. Si el problema continúa, contacta al administrador.
        </p>
        <button onClick={reset}>Reintentar</button>
      </section>
    </main>
  );
}
