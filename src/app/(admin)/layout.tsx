import Link from "next/link";
import { requireAdmin } from "../../modules/authentication/session";
import { SiteBrand } from "../../components/site-brand";
import { AdminNav } from "../../components/admin-nav";
import { DisclosureMenu } from "../../components/disclosure-menu";
import { Logout } from "../../components/logout";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  const navigation = (
    <>
      <AdminNav />
      <div className={styles.sidebarFoot}>
        <Link href="/mi-cuenta">Mi cuenta</Link>
        <Link href="/home">Ver sitio público ↗</Link>
        <Logout />
      </div>
    </>
  );
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <SiteBrand href="/admin" />
        <div className={styles.wideNavigation}>{navigation}</div>
        <DisclosureMenu
          panelId="admin-navigation"
          compactQuery="(max-width: 60rem)"
          className={styles.compactMenu}
        >
          <div id="admin-navigation" className={styles.compactPanel}>
            {navigation}
          </div>
        </DisclosureMenu>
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
