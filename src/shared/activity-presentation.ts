export const activityCategories = [
  { value: "todo", label: "Todo", icon: "list" },
  { value: "eventos", label: "Eventos", icon: "calendar" },
  { value: "cuentas", label: "Cuentas", icon: "userCheck" },
  { value: "rondas", label: "Rondas", icon: "trophy" },
  { value: "publicaciones", label: "Publicaciones", icon: "globe" },
] as const;
export type ActivityCategory = (typeof activityCategories)[number]["value"];
export type ActivityKind = Exclude<ActivityCategory, "todo">;
export function activityCategory(value: unknown): ActivityCategory {
  return (
    activityCategories.find((category) => category.value === value)?.value ??
    "todo"
  );
}
export function activityKind(action: string): ActivityKind {
  if (
    action === "results.published" ||
    action === "results.imported" ||
    action === "annual.published"
  )
    return "publicaciones";
  if (action === "judging.round_decided") return "rondas";
  if (
    action === "season.closed" ||
    action.startsWith("member.") ||
    action.startsWith("admin.") ||
    action.startsWith("invitation.")
  )
    return "cuentas";
  return "eventos";
}
export const activityLabels: Record<string, string> = {
  "invitation.activation.issued": "Invitación de activación emitida",
  "invitation.activation.redeemed": "Cuenta activada",
  "invitation.recovery.issued": "Recuperación de cuenta solicitada",
  "invitation.recovery.redeemed": "Contraseña de cuenta restablecida",
  "invitation.admin.issued": "Invitación de administrador emitida",
  "invitation.admin.redeemed": "Administrador incorporado",
  "invitation.admin.revoked": "Invitación de administrador cancelada",
  "admin.updated": "Datos de administrador actualizados",
  "admin.disabled": "Acceso de administrador desactivado",
  "admin.enabled": "Acceso de administrador reactivado",
  "results.published": "Resultados publicados",
  "results.imported": "Resultados cargados desde una lista",
  "annual.published": "Resultados anuales publicados",
  "judge.created": "Juez invitado registrado",
  "judge.updated": "Datos de juez actualizados",
  "judge.archived": "Juez retirado del catálogo",
  "judging.prepared": "Panel de juzgamiento preparado",
  "judging.started": "Juzgamiento iniciado",
  "judging.round_decided": "Resultado de ronda confirmado",
  "judging.finished": "Juzgamiento finalizado",
  "member.division_changed": "División de socio actualizada",
  "season.closed": "Temporada cerrada",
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

export function relativeActivityTime(value: string, now: number) {
  const elapsed = Math.max(0, now - Date.parse(value));
  if (elapsed < 60_000) return "Hace un momento";
  const formatter = new Intl.RelativeTimeFormat("es-GT", { numeric: "auto" });
  for (const [unit, duration] of [
    ["year", 365 * 86400000],
    ["month", 30 * 86400000],
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
  ] as const) {
    if (elapsed >= duration)
      return formatter.format(-Math.floor(elapsed / duration), unit);
  }
  return "Hace un momento";
}
