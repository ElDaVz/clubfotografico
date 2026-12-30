import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const heading = localFont({
  src: [
    {
      path: "../../public/fonts/Montserrat.woff2",
      weight: "100 900",
      style: "normal",
    },
    {
      path: "../../public/fonts/Montserrat-Italic.woff2",
      weight: "100 900",
      style: "italic",
    },
  ],
  variable: "--font-heading",
  display: "swap",
});
const body = localFont({
  src: [
    {
      path: "../../public/fonts/OpenSans.woff2",
      weight: "300 800",
      style: "normal",
    },
    {
      path: "../../public/fonts/OpenSans-Italic.woff2",
      weight: "300 800",
      style: "italic",
    },
  ],
  variable: "--font-body",
  display: "swap",
});
// Panel reference identity (specs/publishing.md): consumed only by pages
// carrying the `.look` marker, so the public site keeps its current type.
const display = localFont({
  src: [
    {
      path: "../../public/fonts/Poppins-SemiBold.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/fonts/Poppins-Bold.woff2",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/fonts/Poppins-BoldItalic.woff2",
      weight: "700",
      style: "italic",
    },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
});
const alt = localFont({
  src: [
    {
      path: "../../public/fonts/Inter.woff2",
      weight: "100 900",
      style: "normal",
    },
    {
      path: "../../public/fonts/Inter-Italic.woff2",
      weight: "100 900",
      style: "italic",
    },
  ],
  variable: "--font-alt",
  display: "swap",
  preload: false,
});
const code = localFont({
  src: [
    {
      path: "../../public/fonts/FiraCode.woff2",
      weight: "300 700",
      style: "normal",
    },
  ],
  variable: "--font-code",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL ?? "http://localhost:3000"),
  title: {
    default: "Club Fotográfico Quetzaltenango",
    template: "%s · Club Fotográfico",
  },
  description:
    "Fotografía, comunidad y encuentros mensuales en Quetzaltenango, Guatemala.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      className={`${heading.variable} ${body.variable} ${display.variable} ${alt.variable} ${code.variable}`}
    >
      <body>
        <a className="skip" href="#contenido">
          Ir al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
