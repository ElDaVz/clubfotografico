import { currentActor } from "../../modules/authentication/session";
import Link from "next/link";
import { SiteBrand } from "../../components/site-brand";
import styles from "./public.module.css";
import { PublicNavigation } from "./public-navigation";

export default async function PublicLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const actor = await currentActor();
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.masthead}>
          <SiteBrand />
          <PublicNavigation
            account={
              actor
                ? { name: actor.name, division: actor.division ?? undefined }
                : undefined
            }
          />
        </div>
      </header>
      <main id="contenido" tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={`container ${styles.footerContent}`}>
          <SiteBrand />
          <p>
            Fotografía que nos reúne.
            <br />
            <span>Quetzaltenango · Guatemala</span>
          </p>
          <Link href="/ingresar">
            Área de socios <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </footer>
    </div>
  );
}
