import { AppError, text } from "../../shared/errors";

export const divisions = ["Master", "A", "B", "C"] as const;
export type Division = (typeof divisions)[number];
export type Category = "bw" | "color";
export type DivisionConfig = {
  division: Division;
  theme: string;
  category: Category | null;
};
export type EventStatus = "draft" | "announced" | "closed";

export function nominalPeriod(year: unknown, month: unknown) {
  if (
    typeof year !== "number" ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 9999 ||
    typeof month !== "number" ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 11
  ) {
    throw new AppError(
      "Selecciona una temporada válida y una jornada entre 1 y 11.",
    );
  }
  return { year, month };
}

export function lastTuesday(year: number, month: number) {
  nominalPeriod(year, month);
  const last = new Date(Date.UTC(year, month, 0));
  last.setUTCDate(last.getUTCDate() - ((last.getUTCDay() + 5) % 7));
  return last.toISOString().slice(0, 10);
}

const localFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Guatemala",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function localStart(value: Date | string) {
  const parts = Object.fromEntries(
    localFormatter
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
export function parseStart(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
  )
    throw new AppError("Indica la fecha y hora de Guatemala.");
  const wallTime = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(wallTime) || Number(value.slice(0, 4)) < 2000)
    throw new AppError("La fecha y hora no son válidas.");
  // Resolve the wall time through the configured zone, including its historical offsets.
  let instant = wallTime;
  for (let attempt = 0; attempt < 3; attempt++) {
    const displayed = Date.parse(`${localStart(new Date(instant))}:00Z`);
    const correction = wallTime - displayed;
    instant += correction;
    if (correction === 0) break;
  }
  const date = new Date(instant);
  if (localStart(date) !== value)
    throw new AppError("La fecha y hora no son válidas.");
  return date;
}

export function parseDivisions(value: unknown): DivisionConfig[] {
  if (!Array.isArray(value) || value.length !== 4)
    throw new AppError("Configura las cuatro divisiones.");
  return divisions.map((division) => {
    const matches = value.filter(
      (row) => row && typeof row === "object" && row.division === division,
    );
    if (matches.length !== 1)
      throw new AppError("Cada división debe aparecer una sola vez.");
    const row = matches[0];
    if (typeof row.theme !== "string" || row.theme.length > 200)
      throw new AppError("La temática admite hasta 200 caracteres.");
    const category = row.category === "" ? null : row.category;
    if (category !== null && category !== "bw" && category !== "color")
      throw new AppError("Categoría fotográfica inválida.");
    return { division, theme: row.theme.trim(), category };
  });
}
export function revision(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    throw new AppError("Versión del evento inválida.");
  return value;
}
export function reason(value: unknown) {
  return text(value, "Motivo del cambio", 500);
}
export function eventStatus(
  announcedAt: Date | string | null,
  startsAt: Date | string,
  now: number,
): EventStatus {
  return announcedAt === null
    ? "draft"
    : new Date(startsAt).getTime() <= now
      ? "closed"
      : "announced";
}
export const statusLabels: Record<EventStatus, string> = {
  draft: "Borrador",
  announced: "Anunciado",
  closed: "Convocatoria cerrada",
};
export const categoryLabels: Record<Category, string> = {
  bw: "Blanco y negro",
  color: "Color",
};
export function formatStart(value: string) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: "America/Guatemala",
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(value));
}
export function formatDay(value: string | Date) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: "America/Guatemala",
    dateStyle: "long",
  }).format(new Date(value));
}
/** Historical year/month storage represents season/jornada for league events. */
export function periodLabel(year: number, month: number) {
  return `Jornada ${month} · Liga ${year}`;
}
export function eventLabel(event: {
  year: number;
  month: number;
  official: boolean;
  kind?: "league" | "independent" | "annual";
}) {
  if (event.kind === "annual") return `Jornada anual · Liga ${event.year}`;
  return event.official
    ? periodLabel(event.year, event.month)
    : "Encuentro independiente";
}
export function eventIdentity(
  input: {
    kind?: unknown;
    seasonYear?: unknown;
    jornada?: unknown;
    year?: unknown;
    month?: unknown;
  },
  startsAt: Date,
) {
  if (
    input.kind !== undefined &&
    input.kind !== "league" &&
    input.kind !== "independent" &&
    input.kind !== "annual"
  )
    throw new AppError("Tipo de encuentro inválido.");
  if (input.kind === "annual") {
    const year = Number(
      input.seasonYear ?? input.year ?? localStart(startsAt).slice(0, 4),
    );
    if (!Number.isInteger(year) || year < 2000 || year > 9999)
      throw new AppError("Selecciona una temporada válida.");
    return {
      year,
      month: 12,
      official: false,
      kind: "annual" as const,
    };
  }
  if (input.kind === "independent") {
    if (input.seasonYear != null || input.jornada != null)
      throw new AppError("Un encuentro independiente no ocupa una jornada.");
    const local = localStart(startsAt);
    return {
      year: Number(local.slice(0, 4)),
      month: Number(local.slice(5, 7)),
      official: false,
      kind: "independent" as const,
    };
  }
  return {
    ...nominalPeriod(
      input.seasonYear ?? input.year,
      input.jornada ?? input.month,
    ),
    official: true,
    kind: "league" as const,
  };
}
