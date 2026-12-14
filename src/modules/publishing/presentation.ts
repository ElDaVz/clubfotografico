import type { PublicationSnapshot } from "./types";

/** The league period remains the same when the encounter is rescheduled. */
export function publicationMonth(
  publication: Pick<PublicationSnapshot, "seasonYear" | "jornada">,
) {
  return new Intl.DateTimeFormat("es-GT", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(
    new Date(Date.UTC(publication.seasonYear, publication.jornada - 1, 1)),
  );
}
