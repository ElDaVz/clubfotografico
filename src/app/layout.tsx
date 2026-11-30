import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const heading = localFont({
  src: "../../public/fonts/Poppins-SemiBold.ttf",
  variable: "--font-heading",
  weight: "600",
  display: "swap",
});
const body = localFont({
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
  variable: "--font-body",
  display: "swap",
});
const mono = localFont({
  src: "../../public/fonts/FiraCode.ttf",
  variable: "--font-mono",
  weight: "300 700",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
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
      className={`${heading.variable} ${body.variable} ${mono.variable}`}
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
