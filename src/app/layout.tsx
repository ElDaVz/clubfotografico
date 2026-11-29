import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Club Fotográfico Quetzaltenango",
    template: "%s · Club Fotográfico",
  },
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>
        <a className="skip" href="#contenido">
          Ir al contenido
        </a>
        <header>
          <Link href="/mi-cuenta" className="brand">
            <span aria-hidden="true">[</span>
            <span>
              Club Fotográfico<small>Quetzaltenango · Guatemala</small>
            </span>
            <span aria-hidden="true">]</span>
          </Link>
        </header>
        <main id="contenido">{children}</main>
        <footer>Club Fotográfico Quetzaltenango · Área de socios</footer>
      </body>
    </html>
  );
}
