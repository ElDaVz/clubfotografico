import type { TableView } from "./service";
// Quote all strings and neutralize formula prefixes; numeric columns remain numeric.
function cell(value: string | number | null) {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  const first = [...text].find(
    (character) => character.trim() !== "" && character.charCodeAt(0) > 31,
  );
  const safe = first && "=+@-".includes(first) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function standingsCsv(view: TableView, detail: boolean) {
  const rows: (string | number | null)[][] = detail
    ? [
        [
          "socio_id",
          "socio",
          "evento_id",
          "evento",
          "temporada",
          "jornada",
          "division",
          "categoria",
          "foto_id",
          "titulo",
          "puesto",
          "movimiento_id",
          "tipo",
          "puntos",
          "motivo",
          "administrador_id",
          "fecha",
          "compensa_id",
          "regla",
          "revision_resultado",
        ],
        ...view.photos.flatMap((photo) =>
          photo.movements.map((movement) => [
            photo.memberId,
            photo.name,
            photo.eventId,
            photo.eventTitle,
            photo.year,
            photo.month,
            photo.division,
            photo.category,
            photo.id,
            photo.title,
            photo.place,
            movement.id,
            movement.kind,
            movement.delta,
            movement.reason,
            movement.actorId,
            movement.createdAt.toISOString(),
            movement.reversesId,
            photo.ruleVersion,
            photo.sourceRevision,
          ]),
        ),
      ]
    : [
        [
          "puesto",
          "socio_id",
          "socio",
          "participacion",
          "premios",
          "foto_del_mes",
          "ajustes",
          "total",
          "victorias_mes",
          "primeros",
          "segundos",
          "terceros",
          "cuartos",
          "quintos",
          "eventos_bonus_pendiente",
        ],
        ...view.rankings.map((row) => [
          row.rank,
          row.memberId,
          row.name,
          row.participation,
          row.placement,
          row.monthlyBonus,
          row.adjustments,
          row.total,
          row.monthlyWins,
          ...row.places,
          view.pendingMonthlyEvents,
        ]),
      ];
  return (
    "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
  );
}
