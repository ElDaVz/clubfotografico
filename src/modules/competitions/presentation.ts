import { localStart } from "./rules";
import type { EventView } from "./service";

export function filterEvents(
  events: EventView[],
  year: string,
  status: string,
) {
  return events.filter(
    (event) =>
      (!year ||
        String(
          event.official
            ? event.year
            : Number(localStart(event.startsAt).slice(0, 4)),
        ) === year) &&
      (!status || event.status === status),
  );
}
export function upcomingEvent(events: EventView[]) {
  return (
    events
      .filter((event) => event.status === "announced")
      .sort(
        (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
      )[0] ?? null
  );
}

/** Administrative priority, independent of the sporting result order. */
export function dashboardEvent(events: EventView[]) {
  const ascending = (a: EventView, b: EventView) =>
    Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id);
  const active = events
    .filter((event) => event.judgingState === "active")
    .sort(ascending)[0];
  if (active) return { event: active, heading: "Competencia en curso" };
  const pending = events
    .filter(
      (event) => event.status === "closed" && event.judgingState !== "finished",
    )
    .sort(ascending)[0];
  if (pending) return { event: pending, heading: "Pendiente de juzgar" };
  const announced = events
    .filter(
      (event) =>
        event.status === "announced" && event.judgingState !== "finished",
    )
    .sort(ascending)[0];
  if (announced) return { event: announced, heading: "Próxima competencia" };
  const finished = events
    .filter((event) => event.judgingState === "finished")
    .sort((a, b) => -ascending(a, b))[0];
  return finished
    ? { event: finished, heading: "Última competencia finalizada" }
    : null;
}

export const dashboardStages = [
  "Borrador",
  "Anunciada",
  "Convocatoria cerrada",
  "Juzgamiento",
  "Finalizada",
  "Publicada",
] as const;
export function dashboardStage(event: EventView, published: boolean) {
  if (event.judgingState === "finished") return published ? 5 : 4;
  if (event.judgingState === "active") return 3;
  if (event.status === "closed") return 2;
  return event.status === "announced" ? 1 : 0;
}
