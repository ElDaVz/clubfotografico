import Link from "next/link";
import { requireAdmin } from "../../../../modules/authentication/session";
import { readTable } from "../../../../modules/standings/service";
import { AppError } from "../../../../shared/errors";
import { StandingsWorkspace } from "../../../../components/standings-workspace";
export const dynamic = "force-dynamic";
export default async function Standings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireAdmin();
  const query = await searchParams;
  const view = await readTable(actor, {
    ...query,
    division: query.division ?? "Master",
  }).catch((error) => {
    if (error instanceof AppError && error.status === 400) return null;
    throw error;
  });
  if (!view)
    return (
      <>
        <h1>Tabla de liga</h1>
        <p role="alert">Filtros inválidos.</p>
        <Link href="/admin/tablas">Quitar filtros</Link>
      </>
    );
  const summary = {
    filters: view.filters,
    rankings: view.rankings,
    history: view.history,
    pendingMonthlyEvents: view.pendingMonthlyEvents,
  };
  return (
    <>
      <p className="eyebrow">Administración · Clasificación privada</p>
      <h1>Tabla de liga</h1>
      <StandingsWorkspace view={summary} />
    </>
  );
}
