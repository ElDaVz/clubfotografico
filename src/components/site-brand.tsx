import Link from "next/link";

export function SiteBrand() {
  return (
    <Link
      href="/home"
      className="brand"
      aria-label="Club Fotográfico Quetzaltenango · Inicio"
    >
      <span>
        Club <span className="brand-accent">Fotográfico</span>
      </span>
      <span className="brand-location">Quetzaltenango</span>
    </Link>
  );
}
