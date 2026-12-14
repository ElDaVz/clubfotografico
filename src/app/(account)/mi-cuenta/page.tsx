import Link from "next/link";
import { requireActor } from "../../../modules/authentication/session";
import { Logout } from "../../../components/logout";

export const dynamic = "force-dynamic";
export default async function AccountPage() {
  const actor = await requireActor();
  return (
    <section>
      <h1>Hola, {actor.name}</h1>
      <p className="muted">Tu espacio en el Club Fotográfico Quetzaltenango.</p>
      <div className="panel">
        <h2>Mi cuenta</h2>
        <p>Usuario: {actor.username}</p>
        {actor.role === "member" ? (
          <>
            <p>
              División: <strong>{actor.division}</strong>
            </p>
            <p>Membresía activa</p>
          </>
        ) : (
          <p>Acceso de administrador</p>
        )}
      </div>
      <div className="toolbar">
        {actor.role === "admin" && (
          <>
            <Link href="/admin">Resumen general</Link>
            <Link href="/admin/socios">Administrar socios</Link>
            <Link href="/admin/eventos">Administrar competencias</Link>
          </>
        )}
        {actor.role === "member" && (
          <Link href="/tablas">Consultar mi liga</Link>
        )}
        <Logout />
      </div>
    </section>
  );
}
