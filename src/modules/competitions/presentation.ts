import type { EventView } from "./service";

export function filterEvents(
  events: EventView[],
  year: string,
  status: string,
) {
  return events.filter(
    (event) =>
      (!year || String(event.year) === year) &&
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
