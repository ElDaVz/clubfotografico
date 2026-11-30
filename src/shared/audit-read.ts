import { desc, inArray } from "drizzle-orm";
import { assertAdmin, type Claims } from "../modules/authentication/service";
import { database } from "./db";
import { audit } from "./db/schema";

const activityLabels: Record<string, string> = {
  "judge.created": "Juez invitado registrado",
  "judge.updated": "Datos de juez actualizados",
  "judge.archived": "Juez retirado del catálogo",
  "judging.prepared": "Panel de juzgamiento preparado",
  "judging.started": "Juzgamiento iniciado",
  "judging.round_decided": "Resultado de ronda confirmado",
  "judging.finished": "Juzgamiento finalizado",
  "member.division_changed": "División de socio actualizada",
  "member.created": "Socio registrado",
  "member.updated": "Datos de socio actualizados",
  "member.imported": "Socio importado al padrón",
  "submission.reserved": "Inscripción de fotografía iniciada",
  "submission.accepted": "Fotografía validada",
  "submission.edited": "Datos de fotografía actualizados",
  "submission.withdrawn": "Fotografía retirada",
  "submission.rejected": "Fotografía pendiente de corrección",
  "event.deleted": "Borrador de competencia eliminado",
  "event.renamed": "Título de competencia actualizado",
  "event.created": "Borrador de competencia creado",
  "event.draft_updated": "Borrador de competencia actualizado",
  "event.division_updated": "Temática de división actualizada",
  "event.announced": "Competencia anunciada",
  "event.rescheduled": "Horario de competencia actualizado",
};
export async function recentActivity(claims: Claims) {
  await assertAdmin(claims);
  const rows = await database()
    .select({ action: audit.action, createdAt: audit.createdAt })
    .from(audit)
    .where(inArray(audit.action, Object.keys(activityLabels)))
    .orderBy(desc(audit.createdAt), desc(audit.id))
    .limit(5);
  return rows.map((row) => ({
    label: activityLabels[row.action],
    createdAt: row.createdAt.toISOString(),
  }));
}
