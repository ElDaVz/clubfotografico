import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const heading = localFont({
  src: [
    {
      path: "../../public/fonts/Montserrat.ttf",
      weight: "100 900",
      style: "normal",
    },
    {
      path: "../../public/fonts/Montserrat-Italic.ttf",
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
      path: "../../public/fonts/OpenSans.ttf",
      weight: "300 800",
      style: "normal",
    },
    {
      path: "../../public/fonts/OpenSans-Italic.ttf",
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
      path: "../../public/fonts/Poppins-SemiBold.ttf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../public/fonts/Poppins-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../../public/fonts/Poppins-BoldItalic.ttf",
      weight: "700",
      style: "italic",
    },
  ],
  variable: "--font-display",
  display: "swap",
});
const alt = localFont({
  src: [
    {
      path: "../../public/fonts/Inter.ttf",
      weight: "100 900",
      style: "normal",
    },
    {
      path: "../../public/fonts/Inter-Italic.ttf",
      weight: "100 900",
      style: "italic",
    },
  ],
  variable: "--font-alt",
  display: "swap",
});
const code = localFont({
  src: [
    {
      path: "../../public/fonts/FiraCode.ttf",
      weight: "300 700",
      style: "normal",
    },
  ],
  variable: "--font-code",
  display: "swap",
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
