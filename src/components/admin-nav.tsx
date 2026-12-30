"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Administración">
      {[
        ["/admin", "Resumen general"],
        ["/admin/socios", "Socios"],
        ["/admin/eventos", "Eventos"],
        ["/admin/jueces", "Jueces"],
        ["/admin/tablas", "Tabla de liga"],
        ["/admin/administradores", "Administradores"],
      ].map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={
            (
              href === "/admin"
                ? pathname === href
                : pathname.startsWith(href + "/") || pathname === href
            )
              ? "page"
              : undefined
          }
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
