import Link from "next/link";

export function SiteBrand() {
  return (
    <Link
      href="/home"
      className="brand"
      aria-label="Club Fotográfico Quetzaltenango · Inicio"
    >
      <svg
        className="brand-logo"
        viewBox="180 145 500 310"
        aria-hidden="true"
        focusable="false"
      >
        <image href="/brand/logo-versions.png" width="2560" height="702" />
      </svg>
      <span className="brand-location">Quetzaltenango</span>
    </Link>
  );
}
