import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActor } from "../../../modules/authentication/session";
import { readMemberTable } from "../../../modules/standings/service";
import { AppError } from "../../../shared/errors";
import { MemberStandings } from "../../../components/member-standings";
export const dynamic = "force-dynamic";
export default async function MemberLeague({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor("/tablas");
  if (actor.role === "admin") redirect("/admin/tablas");
  const view = await readMemberTable(actor, await searchParams).catch(
    (error) => {
      if (error instanceof AppError && error.status === 403)
        redirect("/ingresar");
      if (error instanceof AppError && error.status === 400) return null;
      throw error;
    },
  );
  if (!view)
    return (
      <>
        <h1>Mi liga</h1>
        <p role="alert">Filtros inválidos.</p>
        <Link href="/tablas">Quitar filtros</Link>
      </>
    );
  return <MemberStandings view={view} />;
}
