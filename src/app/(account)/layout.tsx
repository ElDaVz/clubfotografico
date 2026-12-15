import { AccountNav } from "../../components/account-nav";
import { SiteBrand } from "../../components/site-brand";

export default function AccountLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="account-shell look">
      <div className="utility-bar">
        <div className="container">
          Quetzaltenango · Guatemala <span>Área de socios</span>
        </div>
      </div>
      <header className="account-header container">
        <SiteBrand />
        <AccountNav />
      </header>
      <main id="contenido" className="account-main container" tabIndex={-1}>
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
