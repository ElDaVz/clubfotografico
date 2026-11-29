import Link from "next/link";
import { requireAdmin } from "../../modules/authentication/session";
import { AdminNav } from "../../components/admin-nav";
import { Logout } from "../../components/logout";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/admin" className={styles.brand}>
          Club <span>Fotográfico</span>
          <small>Quetzaltenango</small>
        </Link>
        <AdminNav />
        <div className={styles.sidebarFoot}>
          <Link href="/mi-cuenta">Mi cuenta</Link>
          <Link href="/home">Ver sitio público ↗</Link>
          <Logout />
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <span>Administración del club</span>
          <span>Quetzaltenango · Guatemala</span>
        </header>
        <main id="contenido" tabIndex={-1}>
          {children}
        </main>
        <footer className={styles.footer}>
          Club Fotográfico Quetzaltenango · Área privada
        </footer>
      </div>
    </div>
  );
}
