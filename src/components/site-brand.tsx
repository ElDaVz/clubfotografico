import Image from "next/image";
import Link from "next/link";

export function SiteBrand({ href = "/home" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="brand"
      aria-label={`Club Fotográfico Quetzaltenango · ${href === "/admin" ? "Administración" : "Inicio"}`}
    >
      <Image
        className="brand-logo"
        src="/brand/club-logo.svg"
        alt="Club Fotográfico Quetzaltenango"
        width={804}
        height={356}
        unoptimized
      />
    </Link>
  );
}
